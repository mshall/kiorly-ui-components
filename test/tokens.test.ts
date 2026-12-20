import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cssVar, productAccent, theme } from "../src/tokens";

const tokensCss = readFileSync(join(process.cwd(), "src/generated/tokens.css"), "utf8");
const componentsCss = readFileSync(join(process.cwd(), "src/styles/components.css"), "utf8");

describe("tokens", () => {
  it("every --kx-* token the component CSS reads exists in the generated tokens", () => {
    const used = new Set([...componentsCss.matchAll(/var\(--(kx-[a-z0-9_-]+)/g)].map((m) => m[1]));
    const defined = new Set([...tokensCss.matchAll(/--(kx-[a-z0-9_-]+):/g)].map((m) => m[1]));
    // kx-shimmer is a keyframe name, not a custom property
    const missing = [...used].filter((n) => !defined.has(n!) && n !== "kx-shimmer");
    expect(missing).toEqual([]);
  });
  it("component CSS lives in one layer and uses logical properties only", () => {
    expect(componentsCss).toMatch(/@layer kiorly-ui \{/);
    const physical = componentsCss.match(/\b(margin|padding|border)-(left|right)\b|\b(left|right):|text-align:\s*(left|right)/g) ?? [];
    // one documented exception: the ltr-in-rtl numeric input aligns to the physical right
    expect(physical).toEqual(["text-align: right"]);
  });
  it("dark and light blocks and the product accent context exist", () => {
    expect(tokensCss).toContain(':root[data-theme="dark"], .dark {');
    expect(tokensCss).toContain('[data-kiorly-product="clinic"]');
    expect(tokensCss).toContain('[dir="rtl"] { --kx-font: var(--kx-font-ar); }');
  });
  it("typed helpers", () => {
    expect(cssVar("primary")).toBe("var(--kx-primary)");
    expect(cssVar("primary", "#000")).toBe("var(--kx-primary, #000)");
    expect(productAccent("clinic").graphic).toBe("#0D9488");
    expect(productAccent("clinic", "dark").graphic).toBe("#2DD4BF");
    expect(theme.light.primary).toBe("#3730A3");
  });
});
