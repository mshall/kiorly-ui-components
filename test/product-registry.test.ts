import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REGISTRY as LOGO_REGISTRY, PRODUCT_IDS } from "../src/brand/generated";
import { REGISTRY as WIDGET_REGISTRY, PRODUCT_IDS as WIDGET_IDS } from "../src/brand/widget/generated";
import { colorsFor, labelFor, registerProductBrand, resolveProduct } from "../src/brand/model";
import * as WIDGET from "../src/brand/widget/model";
import { productAccent } from "../src/tokens";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const reg = JSON.parse(read("tokens/brand-registry.json"));
const base = JSON.parse(read("test/fixtures/product-registry-baseline.json"));
const EXISTING = Object.keys(base.registryProducts) as string[];
const productJson = (r: { products: Record<string, unknown> }, id: string) => sha(JSON.stringify(r.products[id]));

describe("product registry: only the built-in products, frozen", () => {
  it("every built-in product entry in the registry, the logo table and the widget logo table is unchanged", () => {
    for (const id of EXISTING) {
      expect(productJson(reg, id), `registry ${id}`).toBe(base.registryProducts[id]);
      expect(productJson(LOGO_REGISTRY as never, id), `logo ${id}`).toBe(base.logoProducts[id]);
      expect(productJson(WIDGET_REGISTRY as never, id), `widget logo ${id}`).toBe(base.widgetLogoProducts[id]);
    }
    expect(Object.keys(reg.products)).toEqual(EXISTING);
    expect([...PRODUCT_IDS]).toEqual(EXISTING);
    expect([...WIDGET_IDS]).toEqual(EXISTING);
  });
  it("brand, surfaces and aliases are unchanged", () => {
    for (const k of ["brand", "surfaces", "aliases"] as const) expect(sha(JSON.stringify(reg[k])), k).toBe(base.brandSections[k]);
  });
  it("the generated stylesheet and Tailwind preset are byte-identical to the baseline", () => {
    expect(sha(read("src/generated/tokens.css"))).toBe(base.generatedFiles.stylesheet);
    expect(sha(read("src/generated/tailwind-preset.cjs"))).toBe(base.generatedFiles.preset);
  });
  it("every built-in product still resolves to the same accent", () => {
    for (const id of EXISTING) {
      const e = reg.products[id];
      expect(productAccent(id as never, "light")).toEqual({ graphic: e.accent.light, text: e.accentText.light, soft: e.accentSoft.light });
      expect(productAccent(id as never, "dark")).toEqual({ graphic: e.accent.dark, text: e.accentText.dark, soft: e.accentSoft.dark });
    }
  });
});

describe("registerProductBrand: the extension point for a product that lives outside this package", () => {
  const cfg = { name: "Kiorly Synthetic", nameAr: "كيورلي تجريبي", label: "Synthetic", accent: { light: "#112233", dark: "#AABBCC" } };
  for (const [label, M] of [["web", { resolveProduct, colorsFor, labelFor, registerProductBrand }], ["widget", WIDGET]] as const) {
    it(`${label}: an unregistered id falls back to core, a registered id resolves and takes its own accent and names`, () => {
      expect(M.resolveProduct("zz-synthetic")).toBe("core");
      expect(M.registerProductBrand("zz-synthetic", cfg)).toBe("zz-synthetic");
      expect(M.resolveProduct("zz-synthetic")).toBe("zz-synthetic");
      expect(M.colorsFor("zz-synthetic" as never, "light").accent).toBe("#112233");
      expect(M.colorsFor("zz-synthetic" as never, "dark").accent).toBe("#AABBCC");
      expect(M.labelFor("zz-synthetic" as never, "en")).toBe("Kiorly Synthetic");
      expect(M.labelFor("zz-synthetic" as never, "ar")).toBe("كيورلي تجريبي");
    });
    it(`${label}: built-in ids, aliases and malformed input are refused`, () => {
      expect(() => M.registerProductBrand("clinic", cfg)).toThrow(/built-in/);
      expect(() => M.registerProductBrand("lab", cfg)).toThrow(/built-in/);
      expect(() => M.registerProductBrand("Bad Id", cfg)).toThrow(/slug/);
      expect(() => M.registerProductBrand("zz-bad", { ...cfg, accent: { light: "red", dark: "#000000" } })).toThrow(/#RRGGBB/);
      expect(() => M.registerProductBrand("zz-bad", { ...cfg, label: "" })).toThrow(/required/);
    });
  }
  it("nothing registered at runtime reaches the shipped tables", () => {
    expect([...PRODUCT_IDS]).not.toContain("zz-synthetic");
    expect(Object.keys(LOGO_REGISTRY.products)).not.toContain("zz-synthetic");
  });
});
