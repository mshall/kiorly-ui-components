import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REGISTRY as LOGO_REGISTRY, PRODUCT_IDS } from "../src/brand/generated";
import { REGISTRY as WIDGET_REGISTRY, PRODUCT_IDS as WIDGET_IDS } from "../src/brand/widget/generated";
import { colorsFor, resolveProduct } from "../src/brand/model";
import { productAccent } from "../src/tokens";

const require = createRequire(import.meta.url);
const COLOR = require("../scripts/color.cjs");
const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const reg = JSON.parse(read("tokens/brand-registry.json"));
const base = JSON.parse(read("test/fixtures/product-registry-baseline.json"));

// Products that existed before the product pair below was registered. Their values are frozen by test/fixtures/product-registry-baseline.json.
const EXISTING = Object.keys(base.registryProducts) as string[];
const NEW_ID = "aesthetics";
const MODES = ["light", "dark"] as const;
const SURF = (m: "light" | "dark") => ({ bg: reg.surfaces[m].bg, surface: reg.surfaces[m].surface, surfaceSecondary: reg.surfaces[m]["surface-secondary"], ink: m === "light" ? "#111827" : "#101322" });
const productJson = (r: { products: Record<string, unknown> }, id: string) => sha(JSON.stringify(r.products[id]));
const stripNew = (s: string) => s.split("\n").filter((l) => !l.includes(NEW_ID)).join("\n");

describe("product colour registry: the new entry", () => {
  const p = reg.products[NEW_ID];
  it("is registered in the resolved registry, the logo table and the widget logo table with the requested values", () => {
    expect(p.accent).toEqual({ light: "#E8735E", dark: "#E8735E" });
    expect(p.accentText).toEqual({ light: "#B8432E", dark: "#EE8873" });
    expect(p.accentSoft).toEqual({ light: "#FDF0ED", dark: "#2A1F2B" });
    expect(p.onAccent).toEqual({ light: "#111827", dark: "#101322" });
    for (const R of [LOGO_REGISTRY, WIDGET_REGISTRY]) {
      const e = (R.products as Record<string, any>)[NEW_ID];
      expect(e.accent).toEqual(p.accent);
      expect(e.accentText).toEqual(p.accentText);
      expect(e.accentSoft).toEqual(p.accentSoft);
    }
    expect(PRODUCT_IDS).toContain(NEW_ID);
    expect(WIDGET_IDS).toContain(NEW_ID);
    expect(resolveProduct(NEW_ID)).toBe(NEW_ID);
    expect(colorsFor(NEW_ID as never, "light").accent).toBe("#E8735E");
    expect(colorsFor(NEW_ID as never, "dark").accent).toBe("#E8735E");
  });
  it("derived shades (solid, hover, on-accent) are computed by the repo generator from the accent and the two overrides, never hand-typed", () => {
    const ov = { light: { accentText: p.accentText.light, accentSoft: p.accentSoft.light }, dark: { accentText: p.accentText.dark, accentSoft: p.accentSoft.dark } };
    for (const m of MODES) {
      const d = COLOR.deriveAccent(p.accent[m], m, SURF(m), ov[m]);
      expect({ solid: p.accentSolid[m], hover: p.accentHover[m], on: p.onAccent[m] }).toEqual({ solid: d.accentSolid, hover: d.accentHover, on: d.onAccent });
    }
  });
  it("every text use reads at WCAG 2.2 AA (4.5:1) in both themes; the rule the generator uses for every product", () => {
    for (const m of MODES) {
      const s = SURF(m);
      for (const [n, g] of [["bg", s.bg], ["surface", s.surface], ["surface-secondary", s.surfaceSecondary], ["accent-soft", p.accentSoft[m]]] as const) {
        expect(COLOR.contrast(p.accentText[m], g), `${m} accent text on ${n}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(COLOR.contrast(p.onAccent[m], p.accentSolid[m]), `${m} label on solid`).toBeGreaterThanOrEqual(4.5);
      expect(COLOR.contrast(p.onAccent[m], p.accentHover[m]), `${m} label on hover`).toBeGreaterThanOrEqual(4.5);
    }
    // the documented values (design note): brand coral as text on white is 2.98:1 and fails, the derived text shade is 5.41:1
    expect(COLOR.contrast("#E8735E", "#FFFFFF")).toBeLessThan(3.0);
    expect(COLOR.contrast("#B8432E", "#FFFFFF")).toBeGreaterThanOrEqual(5.4);
  });
  it("only the brand mark itself is below the 3:1 non-text bar, in the light theme, and nowhere else", () => {
    // Known and recorded in docs/COLOUR-SYSTEM.md: the coral mark is 2.98:1 on white and 2.85:1 on the page ground. It is a logo mark and a fill whose label carries the meaning;
    // text and icons use accentText. If this list grows, or the dark theme appears here, the entry is wrong.
    const failures = (m: "light" | "dark") => COLOR.gateAccent(NEW_ID, m, { accent: p.accent[m], accentSoft: p.accentSoft[m], accentText: p.accentText[m], onAccent: p.onAccent[m], accentSolid: p.accentSolid[m], accentHover: p.accentHover[m] }, SURF(m)) as string[];
    expect(failures("dark")).toEqual([]);
    expect(failures("light").map((f) => f.replace(/^.*?: /, "").split(" #")[0])).toEqual(["brand mark (graphic) on bg", "brand mark (graphic) on surface", "solid accent (UI) on bg"]);
  });
  it("the generated CSS carries the entry in light, dark and auto", () => {
    const css = read("src/generated/tokens.css");
    expect(css).toContain(`[data-kiorly-product="${NEW_ID}"] { --kiorly-product-accent: #E8735E; --kiorly-product-accent-text: #B8432E; --kiorly-product-accent-soft: #FDF0ED;`);
    expect(css).toContain(`.dark[data-kiorly-product="${NEW_ID}"] { --kiorly-product-accent: #E8735E; --kiorly-product-accent-text: #EE8873; --kiorly-product-accent-soft: #2A1F2B;`);
    expect(css).toContain(`:root[data-theme="auto"][data-kiorly-product="${NEW_ID}"] { --kiorly-product-accent: #E8735E; --kiorly-product-accent-text: #EE8873;`);
    expect(productAccent(NEW_ID as never, "light")).toEqual({ graphic: "#E8735E", text: "#B8432E", soft: "#FDF0ED" });
    expect(productAccent(NEW_ID as never, "dark")).toEqual({ graphic: "#E8735E", text: "#EE8873", soft: "#2A1F2B" });
  });
});

describe("product colour registry: no other product changes (byte-identical to the frozen baseline)", () => {
  it("every existing product entry in the registry, the logo table and the widget logo table is unchanged", () => {
    for (const id of EXISTING) {
      expect(productJson(reg, id), `registry ${id}`).toBe(base.registryProducts[id]);
      expect(productJson(LOGO_REGISTRY as never, id), `logo ${id}`).toBe(base.logoProducts[id]);
      expect(productJson(WIDGET_REGISTRY as never, id), `widget logo ${id}`).toBe(base.widgetLogoProducts[id]);
    }
    expect(Object.keys(reg.products)).toEqual([...EXISTING, NEW_ID]);
    expect([...PRODUCT_IDS]).toEqual([...EXISTING, NEW_ID]);
  });
  it("brand, surfaces and aliases are unchanged", () => {
    for (const k of ["brand", "surfaces", "aliases"] as const) expect(sha(JSON.stringify(reg[k])), k).toBe(base.brandSections[k]);
  });
  it("generated CSS and Tailwind preset differ from the baseline only by lines naming the new product", () => {
    expect(sha(stripNew(read("src/generated/tokens.css")))).toBe(base.files["src/generated/tokens.css"]);
    expect(sha(stripNew(read("src/generated/tailwind-preset.cjs")))).toBe(base.files["src/generated/tailwind-preset.cjs"]);
  });
  it("every existing product still resolves to the same accent", () => {
    for (const id of EXISTING) {
      const e = reg.products[id];
      expect(productAccent(id as never, "light")).toEqual({ graphic: e.accent.light, text: e.accentText.light, soft: e.accentSoft.light });
      expect(productAccent(id as never, "dark")).toEqual({ graphic: e.accent.dark, text: e.accentText.dark, soft: e.accentSoft.dark });
    }
  });
});
