import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Clinical-orientation guard, static half (W259, DS-11). Laterality (left/right limb, tooth quadrant) and imaging orientation are never mirrored in RTL.
// The shared CSS may mirror only elements that opted in with `data-flip-rtl` (direction-bearing icons), plus the explicit, documented exceptions below.
// A new mirroring or rotating rule anywhere in src fails this test until it targets `[data-flip-rtl]` or is reviewed and listed with a reason.
// The browser half (computed transforms of tagged fixtures in LTR and RTL) is visual/orientation.spec.ts.
const MIRROR = /scaleX\(\s*-|scale\(\s*-|scale\s*:\s*-|rotate\(\s*180|rotateY|rotate\s*:\s*180|writing-mode\s*:\s*vertical/;
const ALLOWED_SELECTOR_END = /\[data-flip-rtl\]$/;
const EXCEPTIONS: Record<string, string> = {
  '[dir="rtl"] .kx-rail-toggle svg': "rail collapse chevron: a direction icon, never clinical content",
};

const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk("src").filter((f) => /\.(css|tsx?|js)$/.test(f));

describe("clinical orientation is never mirrored by shared CSS", () => {
  it("scans the shipped sources (not an empty set)", () => {
    expect(files.filter((f) => f.endsWith(".css")).length).toBeGreaterThanOrEqual(5);
  });

  it("every mirroring or rotating rule targets [data-flip-rtl] or a listed exception", () => {
    const offenders: string[] = [];
    const seen: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      if (f.endsWith(".css")) {
        for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
          const [, selectors = "", body = ""] = m;
          if (!MIRROR.test(body)) continue;
          for (const sel of selectors.split(",").map((s) => s.replace(/\/\*[\s\S]*?\*\//g, "").trim()).filter(Boolean)) {
            seen.push(sel);
            if (!ALLOWED_SELECTOR_END.test(sel) && !(sel in EXCEPTIONS)) offenders.push(`${f}: ${sel}`);
          }
        }
      } else if (MIRROR.test(src.replace(/rotate\(360/g, ""))) {
        // inline styles in components: only the chart ring uses rotate(-90deg) (not matched); any mirror in TS/TSX must be reviewed
        offenders.push(`${f}: mirroring or rotation in script/markup`);
      }
    }
    expect(offenders).toEqual([]);
    expect(seen.length).toBeGreaterThan(0); // the scan really found the known data-flip-rtl rule
  });

  it("every exception is still present (the list cannot go stale)", () => {
    const all = files.filter((f) => f.endsWith(".css")).map((f) => readFileSync(f, "utf8")).join("\n");
    for (const sel of Object.keys(EXCEPTIONS)) expect(all.includes(sel)).toBe(true);
  });

  it("the guard really fires: a rule mirroring a tagged element is an offender", () => {
    const rule = '[dir="rtl"] [data-clinical-orientation] { transform: scaleX(-1); }';
    const [, selector = "", body = ""] = /([^{}]+)\{([^{}]*)\}/.exec(rule) ?? [];
    expect(MIRROR.test(body) && !ALLOWED_SELECTOR_END.test(selector.trim())).toBe(true);
  });
});
