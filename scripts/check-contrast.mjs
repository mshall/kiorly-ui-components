// WCAG contrast gate over the token pairs the components actually use (jsdom/axe cannot compute colour contrast, so this closes that gap).
// Reads the GENERATED css, so a token change that breaks a pair fails CI. Text pairs need 4.5:1, non-text UI pairs 3:1.
import { readFileSync } from "node:fs";
import { PAIRS, themesFromCss, resolve, ratio } from "./contrast-lib.mjs";
const css = readFileSync(new URL("../src/generated/tokens.css", import.meta.url), "utf8");
const { light, dark } = themesFromCss(css);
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
    const vars = mode === "dark" ? dark : light;
    for (const g of [p.accentSoft[mode], resolve(vars, "kx-bg"), resolve(vars, "kx-surface")]) {
      const r = ratio(p.accentText[mode], g);
      if (r < 4.5) { bad++; console.log(`FAIL ${mode.padEnd(5)} product ${id} accent text on ${g}: ${r.toFixed(2)} (min 4.5)`); }
    }
    for (const k of ["accentSolid", "accentHover"]) {
      const r = ratio(p.onAccent[mode], p[k][mode]);
      if (r < 4.5) { bad++; console.log(`FAIL ${mode.padEnd(5)} product ${id} on-accent on ${k}: ${r.toFixed(2)} (min 4.5)`); }
    }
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
console.log(`contrast: all ${PAIRS.length * 2 + Object.keys(reg.products).length * 5} pairs pass`);
