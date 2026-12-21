// Kiorly colour maths and the accessibility gate. Dependency free, deterministic.
// Used by generate.cjs (product accent derivation), scripts/build-tokens.cjs (theme derivation) and the tests.
//
// ALGORITHM (documented in docs/COLOUR-SYSTEM.md):
//   1. A brand colour (the mark) is NEVER changed. Everything that has to carry text or sit under text is DERIVED from it.
//   2. Work in OKLCH. To fix a failing pair, move ONLY the lightness (L) of the derived colour, in the direction that increases contrast
//      (darker on light themes, lighter on dark themes), in steps of 0.002, keeping hue (h) and chroma (C). If the colour leaves the sRGB gamut,
//      chroma is reduced just enough to stay inside it (hue and lightness are kept).
//   3. The first step that satisfies EVERY required pair at the TARGET ratio wins, so the shift is the minimum. A colour that already passes is returned unchanged.
//   4. TARGET (4.6 text, 3.1 non-text) is above the BAR (4.5 text, 3.0 non-text): the gate fails below the bar, derivation aims above it, so rounding never lands under 4.5.
"use strict";
const BAR = { text: 4.5, ui: 3.0 };
const TARGET = { text: 4.6, ui: 3.1 };

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const delin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

function toOklch(h) {
  const [r, g, b] = rgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), h: (Math.atan2(B, A) * 180) / Math.PI };
}
function fromOklch({ L, C, h }, clip = false) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgbLin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const inGamut = rgbLin.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  return { inGamut, hex: hex(rgbLin.map((v) => delin(Math.max(0, Math.min(1, v))))) };
}
/** Same hue and lightness, chroma reduced until the colour is inside sRGB. */
function gamutHex(c) {
  let lo = 0, hi = c.C, best = fromOklch({ ...c, C: 0 });
  if (fromOklch(c).inGamut) return fromOklch(c).hex;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; const r = fromOklch({ ...c, C: mid }); if (r.inGamut) { lo = mid; best = r; } else hi = mid; }
  return best.hex;
}

/**
 * Minimal lightness shift of `base` (hue and chroma kept) so that `ok(candidate)` holds.
 * dir: "darken" lowers L, "lighten" raises it. Returns { hex, shifted, dL } or throws when no lightness in range satisfies `ok`.
 */
function deriveShift(base, dir, ok) {
  if (ok(base)) return { hex: base, shifted: false, dL: 0 };
  const o = toOklch(base);
  const step = dir === "darken" ? -0.002 : 0.002;
  for (let L = o.L + step, n = 0; L >= 0 && L <= 1; L += step, n++) {
    const cand = gamutHex({ L, C: o.C, h: o.h });
    if (ok(cand)) return { hex: cand, shifted: true, dL: Math.round((L - o.L) * 1000) / 1000 };
  }
  throw new Error(`no lightness of ${base} satisfies the required contrast (${dir})`);
}

/** Text (or glyph) colour to put ON a solid fill: white or the dark ink, whichever reads better. */
function bestOn(bg, light = "#FFFFFF", dark = "#101322") { return contrast(light, bg) >= contrast(dark, bg) ? light : dark; }

/**
 * Derive every accent-dependent token of one product for one mode.
 *   accent       brand colour (the mark). Unchanged.
 *   accentSoft   tinted ground (mix toward the surface).
 *   accentText   text and icon colour for accent-coloured text on bg, surface, surface-secondary AND accentSoft (>= TARGET.text).
 *   onAccent     label colour for a solid accent fill.
 *   accentSolid  the fill itself when text sits on it: the accent, shifted minimally only if no label reaches TARGET.text on it.
 *   accentHover  hover state of the solid fill: one visible step (dL 0.05) further in the contrast-improving direction, then re-checked.
 */
function deriveAccent(accent, mode, S, overrides = {}) {
  const dir = mode === "light" ? "darken" : "lighten";
  const grounds = [S.bg, S.surface, S.surfaceSecondary];
  const soft = overrides.accentSoft ?? (mode === "light" ? mix(accent, "#FFFFFF", 0.9) : mix(accent, S.bg, 0.82));
  const allGrounds = [...grounds, soft];
  const text = overrides.accentText ?? deriveShift(accent, dir, (c) => allGrounds.every((g) => contrast(c, g) >= TARGET.text)).hex;
  // Solid fill: keep the brand colour when white or ink text reaches the target on it; otherwise shift lightness the minimum.
  const solid = overrides.accentSolid ?? deriveShift(accent, mode === "light" ? "darken" : "lighten", (c) => Math.max(contrast("#FFFFFF", c), contrast(S.ink, c)) >= TARGET.text).hex;
  const on = overrides.onAccent ?? bestOn(solid, "#FFFFFF", S.ink);
  // Hover moves toward the side the label contrasts with MORE: darker under white text, lighter under ink text.
  const hoverDir = on === "#FFFFFF" ? "darken" : "lighten";
  const o = toOklch(solid);
  const hover = overrides.accentHover ?? deriveShift(gamutHex({ L: Math.max(0, Math.min(1, o.L + (hoverDir === "darken" ? -0.05 : 0.05))), C: o.C, h: o.h }), hoverDir, (c) => contrast(on, c) >= TARGET.text).hex;
  return { accent, accentSoft: soft, accentText: text, onAccent: on, accentSolid: solid, accentHover: hover };
}

/** Full matrix for one product and mode. Returns a list of failures (empty = pass). Every pair uses the BAR, not the target. */
function gateAccent(id, mode, d, S) {
  const f = [];
  const need = (what, a, b, min) => { const r = contrast(a, b); if (r < min) f.push(`${id} ${mode}: ${what} ${a} on ${b} = ${r.toFixed(2)} (< ${min})`); };
  for (const [n, g] of [["bg", S.bg], ["surface", S.surface], ["surface-secondary", S.surfaceSecondary], ["accent-soft", d.accentSoft]]) need(`accent text on ${n}`, d.accentText, g, BAR.text);
  need("on-accent label on solid", d.onAccent, d.accentSolid, BAR.text);
  need("on-accent label on hover", d.onAccent, d.accentHover, BAR.text);
  need("brand mark (graphic) on bg", d.accent, S.bg, BAR.ui);
  need("brand mark (graphic) on surface", d.accent, S.surface, BAR.ui);
  need("solid accent (UI) on bg", d.accentSolid, S.bg, BAR.ui);
  return f;
}

module.exports = { BAR, TARGET, rgb, hex, lum, contrast, mix, toOklch, fromOklch, gamutHex, deriveShift, bestOn, deriveAccent, gateAccent };
