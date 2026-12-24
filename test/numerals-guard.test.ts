import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain ESM script without types
import { compare, scanRepo, scanText } from "../scripts/numerals-guard.mjs";

const ids = (t: string) => scanText(t).findings.map((f: { rule: string }) => f.rule);

describe("numerals guard rules", () => {
  it("flags direct Intl number and date formatting, toLocale*String, Arabic-Indic digits and nu-arab", () => {
    expect(ids('const f = new Intl.NumberFormat("ar-EG")')).toEqual(["intl-number"]);
    expect(ids('Intl.DateTimeFormat("ar", {})')).toEqual(["intl-datetime"]);
    expect(ids("price.toLocaleString('ar-EG')")).toEqual(["to-locale"]);
    expect(ids("d.toLocaleDateString()")).toEqual(["to-locale"]);
    expect(ids("d . toLocaleTimeString ()")).toEqual(["to-locale"]);
    expect(ids('const n = "\u0661\u0662\u0663"')).toEqual(["arabic-indic"]); // a run of digits is one finding
    expect(ids('const p = "\u06F1"')).toEqual(["arabic-indic"]);
    expect(ids('locale + "-u-nu-arab"')).toEqual(["nu-arab"]);
    expect(ids('{ numberingSystem: "arab" }')).toEqual(["nu-arab"]);
    expect(ids('<html data-numerals="arab">')).toEqual(["nu-arab"]);
  });
  it("does not flag the contract, latin numbering, Arabic letters or whole-line comments", () => {
    expect(ids('import { formatMoney } from "@kiorly/ui-components/format";')).toEqual([]);
    expect(ids('{ numberingSystem: "latn" }')).toEqual([]);
    expect(ids("const label = \"\u0627\u0644\u0645\u0631\u064A\u0636\"")).toEqual([]);
    expect(ids("// do not use Intl.NumberFormat or toLocaleString( here")).toEqual([]);
    expect(ids(" * \u0661\u0662\u0663")).toEqual([]);
    expect(ids("Number(x).toFixed(2)")).toEqual([]);
  });
  it("a reviewed exception needs a reason marker and is counted separately", () => {
    const r = scanText("// numerals-ok: digit converter\nconst a = '\u0660';\nconst b = '\u0661'; // numerals-ok: table");
    expect(r.findings).toEqual([]);
    expect(r.allowed).toHaveLength(2);
  });
});

describe("shrink-only baseline", () => {
  const scan = { files: { "a.ts": { total: 3, byRule: { "to-locale": 3 } }, "b.ts": { total: 1, byRule: {} } }, allowed: 0, total: 4 };
  it("passes at or below the baseline", () => expect(compare(scan, { files: { "a.ts": 3, "b.ts": 2 } }).grew).toEqual([]));
  it("fails on growth and on a new file", () => {
    expect(compare(scan, { files: { "a.ts": 2, "b.ts": 1 } }).grew.map((g: { file: string }) => g.file)).toEqual(["a.ts"]);
    expect(compare(scan, { files: { "a.ts": 3 } }).grew.map((g: { file: string }) => g.file)).toEqual(["b.ts"]);
  });
  it("reports stale (below baseline) entries so the baseline can be tightened", () => {
    expect(compare(scan, { files: { "a.ts": 5, "b.ts": 1, "gone.ts": 2 } }).stale.map((s: { file: string }) => s.file).sort()).toEqual(["a.ts", "gone.ts"]);
  });
});

describe("repository scan", () => {
  it("skips tests, generated code, node_modules and locale files; scans the rest", () => {
    const dir = mkdtempSync(join(tmpdir(), "numerals-"));
    execFileSync("git", ["init", "-q", dir]);
    for (const [f, body] of Object.entries({
      "src/a.ts": "x.toLocaleString()",
      "src/a.test.ts": "x.toLocaleString()",
      "src/__tests__/b.ts": "x.toLocaleString()",
      "src/locales/ar.ts": "'\u0661'",
      "node_modules/p/i.js": "x.toLocaleString()",
      "src/gen.gen.ts": "x.toLocaleString()",
      "src/c.tsx": "new Intl.NumberFormat('en')",
      "README.md": "x.toLocaleString()",
    })) {
      mkdirSync(join(dir, f, ".."), { recursive: true });
      writeFileSync(join(dir, f), body);
    }
    execFileSync("git", ["-C", dir, "add", "-A"]);
    const r = scanRepo(dir);
    expect(Object.keys(r.files).sort()).toEqual(["src/a.ts", "src/c.tsx"]);
    expect(r.total).toBe(2);
  });
});

describe("this repository", () => {
  it("has no direct Intl or toLocale formatting outside src/format and src/i18n (baseline 0)", () => {
    const out = execFileSync("node", ["scripts/numerals-guard.mjs", "--root", ".", "--baseline", "scripts/numerals-baseline.json", "--exclude", "src/format/", "--exclude", "src/i18n/", "--exclude", "scripts/", "--exclude", "gallery/", "--exclude", "visual/", "--strict"], { encoding: "utf8" });
    expect(out).toContain("0 finding(s)");
  });
});
