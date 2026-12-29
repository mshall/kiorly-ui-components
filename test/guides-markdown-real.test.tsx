import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  GuideViewer, describeGuideCondition, guideConditionTokens, guidesFromMarkdown, missingGuideConditionLabels, parseGuideCondition, parseGuideMarkdown,
  type GuideConditionLabels,
} from "../src/guides";

/** Real KFB articles (read-only copies from the product repos, see test/fixtures/guides). */
const read = (name: string) => readFileSync(join(process.cwd(), "test/fixtures/guides", name), "utf8");
const MARKUP = /_\(|\)_/;

describe("localized condition markers (real dental and pharmacy articles)", () => {
  const dental = (["en", "ar", "fr", "es"] as const).map((l) => [l, parseGuideMarkdown(read(`dental-d-consent.${l}.md`))!] as const);
  it("reads the same step conditions in en, ar, fr and es, with no raw marker left in any step text", () => {
    const en = dental[0]![1];
    expect(en.steps.some((s) => s.when)).toBe(true);
    for (const [, a] of dental) {
      expect(a.steps.length).toBe(en.steps.length);
      expect(a.steps.map((s) => s.when)).toEqual(en.steps.map((s) => s.when));
      for (const s of a.steps) expect(s.text).not.toMatch(MARKUP);
    }
    expect(en.steps.find((s) => s.when?.includes("state:minor"))!.when).toBe("perm:dental.front_desk AND state:minor=true");
  });
  it("pharmacy Arabic matches pharmacy English", () => {
    const en = parseGuideMarkdown(read("pharmacy-p-stock-count.en.md"))!;
    const ar = parseGuideMarkdown(read("pharmacy-p-stock-count.ar.md"))!;
    expect(ar.steps.map((s) => s.when)).toEqual(en.steps.map((s) => s.when));
    expect(ar.steps.some((s) => s.when === "perm:inventory.count.approve")).toBe(true);
    for (const s of ar.steps) expect(s.text).not.toMatch(MARKUP);
  });
  it("accepts a curly apostrophe, extra markers by option, and leaves an unknown marker with plain prose alone", () => {
    const md = (line: string) => `---\nguideId: g\nlocale: fr\n---\n# T\n\n## 4. Étapes\n\n1. A\n2. ${line}\n`;
    expect(parseGuideMarkdown(md("B _(s’applique si: texte libre)_"))!.steps[1]).toEqual({ id: "s2", text: "B", when: "texte libre" });
    expect(parseGuideMarkdown(md("B _(seulement si: texte libre)_"))!.steps[1]!.when).toBeUndefined();
    expect(parseGuideMarkdown(md("B _(seulement si: texte libre)_"), { conditionMarkers: ["seulement si"] })!.steps[1]!.when).toBe("texte libre");
    expect(parseGuideMarkdown(md("B _(autre mot: `perm:x`)_"))!.steps[1]).toEqual({ id: "s2", text: "B", when: "perm:x" });
  });
  it("keeps articles of other repos unchanged: no condition, no markup eaten (radiology, lab, account)", () => {
    for (const f of ["radiology-sign-release.fr.md", "lab-corrections-revocation.fr.md", "account-acc-email.en.md"]) {
      const a = parseGuideMarkdown(read(f))!;
      expect(a.steps.length).toBeGreaterThan(1);
      expect(a.steps.every((s) => s.when === undefined)).toBe(true);
    }
  });
});

describe("bare prose conditions (Business mobile style)", () => {
  it("stay in the step text by default and move to `when` only with bareConditions", () => {
    const fr = read("bm-desk-pay.fr.md");
    const plain = parseGuideMarkdown(fr)!;
    expect(plain.steps.some((s) => MARKUP.test(s.text))).toBe(true);
    const bare = parseGuideMarkdown(fr, { bareConditions: true })!;
    expect(bare.steps.every((s) => !MARKUP.test(s.text))).toBe(true);
    expect(bare.steps[2]).toMatchObject({ when: "Si vous encaissez en ligne" });
    const en = parseGuideMarkdown(read("bm-desk-pay.en.md"), { bareConditions: true })!;
    expect(en.steps[1]!.when).toBe("If you collect online + you take a deposit and not the full amount");
  });
});

describe("condition model", () => {
  it("parses AND terms, any() alternatives, negation, values and free text", () => {
    const t = parseGuideCondition("perm:pos.sell AND !flag:x.y AND any(perm:a.b | perm:c.d) AND state:minor=true");
    expect(t.map((x) => x.alternatives.length)).toEqual([1, 1, 2, 1]);
    expect(t[1]!.alternatives[0]).toMatchObject({ kind: "flag", name: "x.y", negated: true, token: "flag:x.y" });
    expect(t[3]!.alternatives[0]).toMatchObject({ token: "state:minor=true", base: "state:minor", value: "true" });
    expect(parseGuideCondition("the patient is a minor")[0]!.alternatives[0]!.kind).toBe("text");
    expect(guideConditionTokens("perm:a AND perm:a AND any(perm:b | state:c=1) AND free text")).toEqual(["perm:a", "perm:b", "state:c=1"]);
  });
  const fr: GuideConditionLabels = {
    labels: { "perm:dental.front_desk": "accès à l'accueil", "state:minor=true": "le patient est mineur", "perm:pos.shift": "gérer la caisse", "perm:pos.cash_drawer": "tiroir-caisse", "state:shift": "état de la caisse" },
    and: "et", or: "ou", not: (l) => `sans ${l}`,
  };
  it("describes a real dental condition with product-supplied labels", () => {
    expect(describeGuideCondition("perm:dental.front_desk AND state:minor=true", fr)).toBe("accès à l'accueil et le patient est mineur");
    expect(describeGuideCondition("any(perm:pos.shift | perm:pos.cash_drawer) AND !perm:dental.front_desk", fr)).toBe("(gérer la caisse ou tiroir-caisse) et sans accès à l'accueil");
    expect(describeGuideCondition("state:shift=NONE", fr)).toBe("état de la caisse");
  });
  it("never guesses: a token without a label stays raw (or goes through `unknown`), free text is untouched", () => {
    expect(describeGuideCondition("perm:nope AND the till is open", fr)).toBe("perm:nope et the till is open");
    expect(describeGuideCondition("perm:nope", { ...fr, unknown: (a) => `[${a.kind}]` })).toBe("[perm]");
  });
  it("lists the tokens a dictionary does not cover, over the real articles", () => {
    const guides = guidesFromMarkdown([read("dental-d-consent.fr.md"), read("dental-d-consent.ar.md")]);
    expect(missingGuideConditionLabels(guides, {})).toEqual(["perm:dental.front_desk", "state:minor=true"]);
    expect(missingGuideConditionLabels(guides, { "perm:dental.front_desk": "x", "state:minor": "y" })).toEqual([]);
  });
});

describe("GuideViewer conditions", () => {
  const labels = { search: "S", draft: "D", fallback: "F", needsFeature: "N", open: "O", results: (n: number) => `${n}`, appliesWhen: "s'applique si" };
  const guides = guidesFromMarkdown([read("dental-d-consent.fr.md")]);
  it("shows the readable label when the product passes a dictionary, the written condition otherwise", () => {
    const dict: GuideConditionLabels = { labels: { "perm:dental.front_desk": "accès à l'accueil", "state:minor": "le patient est mineur" }, and: "et", or: "ou", not: (l) => `sans ${l}` };
    const a = render(<GuideViewer guides={guides} locale="fr" labels={{ ...labels, conditions: dict }} />);
    const text = [...a.container.querySelectorAll(".kui-guides__when")].map((e) => e.textContent);
    expect(text).toContain(" (s'applique si: accès à l'accueil et le patient est mineur)");
    expect(a.container.textContent).not.toContain("perm:");
    a.unmount();
    const b = render(<GuideViewer guides={guides} locale="fr" labels={labels} />);
    expect(b.container.textContent).toContain("perm:dental.front_desk AND state:minor=true");
  });
});

describe("routes fallback (never invents a link)", () => {
  const md = "---\nguideId: g-1\nlocale: en\n---\n# T\n\n## 4. Steps\n\n1. A\n2. B\n";
  it("uses the supplied route only when the article has none and the route is in-app", () => {
    expect(guidesFromMarkdown([md])[0]!.deepLink).toBeUndefined();
    expect(guidesFromMarkdown([md], { routes: { "g-1": "/pos" } })[0]!.deepLink).toBe("/pos");
    expect(guidesFromMarkdown([md], { routes: { "g-1": "https://evil.test" } })[0]!.deepLink).toBeUndefined();
    expect(guidesFromMarkdown([md], { routes: { other: "/pos" } })[0]!.deepLink).toBeUndefined();
    expect(guidesFromMarkdown([md.replace("locale: en", "locale: en\nroute: /own")], { routes: { "g-1": "/pos" } })[0]!.deepLink).toBe("/own");
  });
});

describe("step numbers and the source-text badge", () => {
  const labels = { search: "S", draft: "Draft translation", draftSource: "Not yet reviewed", fallback: "F", needsFeature: "N", open: "O", results: (n: number) => `${n}` };
  it("keeps list-style on the steps list against a Tailwind-preflight-like reset", () => {
    const css = readFileSync(join(process.cwd(), "src/styles/components.css"), "utf8");
    const rule = /\.kui-guides__steps\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(rule).toMatch(/list-style:\s*decimal/);
    const style = document.createElement("style");
    style.textContent = `ol, ul, menu { list-style: none; margin: 0; padding: 0; } .kui-guides__steps { ${rule} }`;
    document.head.appendChild(style);
    const { container } = render(<GuideViewer guides={guidesFromMarkdown([read("dental-d-consent.en.md")])} locale="en" labels={labels} />);
    expect(getComputedStyle(container.querySelector(".kui-guides__steps")!).listStyleType).toBe("decimal");
    style.remove();
  });
  it("uses draftSource for an unreviewed English source article, draft for a translation, and draft when draftSource is absent", () => {
    const en = guidesFromMarkdown([read("dental-d-consent.en.md"), read("dental-d-consent.fr.md")]);
    expect(en[0]!.locales.en!.status).toBe("SOURCE_AUTHORED");
    const a = render(<GuideViewer guides={en} locale="en" labels={labels} />);
    expect(a.container.querySelector("[data-kind='draft']")!.textContent).toBe("Not yet reviewed");
    a.unmount();
    const b = render(<GuideViewer guides={en} locale="fr" labels={labels} />);
    expect(b.container.querySelector("[data-kind='draft']")!.textContent).toBe("Draft translation");
    b.unmount();
    const c = render(<GuideViewer guides={en} locale="en" labels={{ ...labels, draftSource: undefined }} />);
    expect(c.container.querySelector("[data-kind='draft']")!.textContent).toBe("Draft translation");
  });
});
