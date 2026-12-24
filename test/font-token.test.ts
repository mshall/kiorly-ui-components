import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const tokensCss = readFileSync(join(root, "src/generated/tokens.css"), "utf8");
const preset = readFileSync(join(root, "src/generated/tailwind-preset.cjs"), "utf8");
const decl = (name: string) => tokensCss.match(new RegExp(`^\\s*--${name}:\\s*(.+);$`, "m"))?.[1];

describe("single Latin font token (D-X)", () => {
  it("--kx-font-latin starts with Jost and ends in a generic family", () => {
    const v = decl("kx-font-latin") as string;
    expect(v.startsWith('"Jost",')).toBe(true);
    expect(v).toContain("system-ui");
    expect(v.trim().endsWith("sans-serif")).toBe(true);
  });
  it("--kx-font follows the Latin token (one place to roll back)", () => {
    expect(decl("kx-font")).toBe("var(--kx-font-latin)");
    expect(preset).toContain("var(--kx-font-latin)");
  });
  it("the approved Arabic typography token and the RTL switch are untouched", () => {
    expect(decl("kx-font-ar")).toBe('"Tajawal", "IBM Plex Sans Arabic", "Jost", system-ui, -apple-system, "Segoe UI", sans-serif');
    expect(tokensCss).toContain('[dir="rtl"] { --kx-font: var(--kx-font-ar); }');
  });
  it("tabular figures utility exists for dose and result columns", () => {
    expect(tokensCss).toContain(".kx-tnum { font-variant-numeric: tabular-nums; }");
  });
  it("no font binaries and no external font host in the repo sources", () => {
    const bad: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        if (["node_modules", ".git", "dist"].includes(n)) continue;
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(woff2?|ttf|otf)$/i.test(n)) bad.push(p);
      }
    };
    walk(root);
    expect(bad).toEqual([]);
    expect(tokensCss).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });
});
