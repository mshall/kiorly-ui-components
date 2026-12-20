// WCAG contrast gate over the token pairs the components actually use (jsdom/axe cannot compute colour contrast, so this closes that gap).
// Reads the GENERATED css, so a token change that breaks a pair fails CI. Text pairs need 4.5:1, non-text UI pairs 3:1.
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/generated/tokens.css", import.meta.url), "utf8");
const block = (header) => {
  const i = css.indexOf(header);
  if (i < 0) throw new Error(`token block not found: ${header}`);
  const j = css.indexOf("\n}", i);
  return css.slice(i, j);
};
const parse = (b) => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const light = parse(block(":root {"));
const dark = { ...light, ...parse(block(':root[data-theme="dark"], .dark {')) };

const resolve = (vars, name, depth = 0) => {
  let v = vars[name];
  if (v === undefined) throw new Error(`unknown token --${name}`);
  const m = /^var\(--([a-z0-9-]+)\)$/.exec(v);
  return m && depth < 8 ? resolve(vars, m[1], depth + 1) : v;
};
const rgb = (hex) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };
const lum = (hex) => { const [r, g, b] = rgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground token, background token, minimum, where used]
const PAIRS = [
  ["on-primary", "primary", 4.5, "Button primary"],
  ["on-secondary", "secondary", 4.5, "Button secondary"],
  ["text-inverse", "danger", 4.5, "Button danger"],
  ["text", "bg", 4.5, "body text"],
  ["text", "surface", 4.5, "cards, fields"],
  ["text-muted", "surface", 4.5, "descriptions"],
  ["text-muted", "bg", 4.5, "descriptions on page"],
  ["text", "bg-subtle", 4.5, "pill neutral"],
  ["info", "info-soft", 4.5, "pill info"],
  ["success", "success-soft", 4.5, "pill success"],
  ["warning", "warning-soft", 4.5, "pill warning"],
  ["danger", "danger-soft", 4.5, "pill danger, error text"],
  ["text", "danger-soft", 4.5, "ErrorState body"],
  ["input", "surface", 3, "field border (non-text)"],
  ["focus", "surface", 3, "focus ring (non-text)"],
  ["focus", "bg", 3, "focus ring on page (non-text)"],
  ["danger", "surface", 4.5, "field error text"],
  ["primary-brand", "surface", 3, "chart series 1 (non-text)"],
  ["info", "surface", 3, "chart series 2 (non-text)"],
  ["success", "surface", 3, "chart series 3 (non-text)"],
  ["warning", "surface", 3, "chart series 4 (non-text)"],
  ["danger", "surface", 3, "chart series 5 (non-text)"],
  ["text-muted", "surface", 3, "chart series 6 (non-text)"],
];
let bad = 0;
for (const [name, vars] of [["light", light], ["dark", dark]]) {
  for (const [fg, bg, min, use] of PAIRS) {
    const r = ratio(resolve(vars, `kx-${fg}`), resolve(vars, `kx-${bg}`));
    const ok = r >= min;
    if (!ok) bad++;
    if (!ok || process.argv.includes("--verbose")) console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(5)} ${fg} on ${bg}: ${r.toFixed(2)} (min ${min}) ${use}`);
  }
}
// product accent pills: text on soft, per product, per theme
const reg = JSON.parse(readFileSync(new URL("../tokens/brand-registry.json", import.meta.url), "utf8"));
for (const [id, p] of Object.entries(reg.products)) {
  for (const mode of ["light", "dark"]) {
    // the product pill keeps its label in the text colour (accent text on the soft ground is below AA for some products), so that is the pair that must pass
    const r = ratio(resolve(mode === "dark" ? dark : light, "kx-text"), p.accentSoft[mode]);
    if (r < 4.5) { bad++; console.log(`FAIL ${mode.padEnd(5)} product ${id} text on accent soft: ${r.toFixed(2)} (min 4.5)`); }
  }
}
// card kit (warm paper surfaces): every text colour on the tile, per theme and per product accent
const { createRequire } = await import("node:module");
const kit = createRequire(import.meta.url)("../src/cards/source/tokens.cjs");
let kitPairs = 0;
const check = (fg, bg, min, what) => { kitPairs++; const r = ratio(fg, bg); if (r < min) { bad++; console.log(`FAIL card kit ${what}: ${r.toFixed(2)} (min ${min})`); } };
for (const mode of ["light", "dark"]) {
  const t = kit.themes[mode];
  for (const k of ["ink", "muted", "primary", "danger", "warning", "success"]) check(t[k], t.tile, 4.5, `${mode} ${k} on tile`);
  check(t["on-primary"], t.primary, 4.5, `${mode} on-primary on primary`);
  for (const [name, b] of Object.entries(kit.brands)) {
    check(b[mode]["accent-text"], t.tile, 4.5, `${mode} ${name} accent-text on tile`);
    check(b[mode]["on-chip"], b[mode].chip, 4.5, `${mode} ${name} chip label`);
  }
}
console.log(`card kit contrast pairs checked: ${kitPairs}`);
if (bad) { console.error(`${bad} contrast pair(s) below the WCAG minimum`); process.exit(1); }
console.log(`contrast: all ${PAIRS.length * 2 + Object.keys(reg.products).length * 2} pairs pass`);
