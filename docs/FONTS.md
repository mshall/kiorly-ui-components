# Fonts decision

Decision: this public repository ships NO font files (no woff, woff2, ttf) and no CSS that embeds a font as data. The library declares font stacks only, through the `--kx-font-*` tokens, with system fallbacks (Arabic: the platform's Arabic UI face).

Why: the Arabic and display typefaces used by the products are licensed or have separate redistribution terms, and binary assets in a public repo cannot be recalled. The card kit's Arabic font CSS (the Tajawal `@font-face` file) was therefore not ported in 0.2.0.

How products get the fonts: each product serves its own font files from its own build (self-hosted, its own licence record), and declares the `@font-face` rules next to its entry CSS using the family names the tokens expect. The `/static` bundle used by Dental and Radiology: the vertical framework keeps its font folder; the shared CSS only references the family name and falls back to system fonts when the file is absent.

Guards: the naming and tarball allow-list checks already reject non-text assets (pack allow-list: `dist/`, docs, API snapshot, two scripts, README, CHANGELOG). A CI check will also fail on any `*.woff*`, `*.ttf`, `*.otf` or `url(data:font` in the repository.

Open for the founder: confirm the licence terms of the display and Arabic typefaces before any decision to move them into the private premium-components repo.

## Latin typeface: Jost (founder decision D-X, one family across the ecosystem)

Token: `--kx-font-latin` (generated from `tokens/tokens.json` `typography.stack`; Tailwind key `kx-latin`). `--kx-font` is `var(--kx-font-latin)`, so every component already follows it. The Arabic token `--kx-font-ar` and the `[dir="rtl"]` / `lang="ar"` switch are unchanged by this decision.

Rollback: revert the one value `typography.stack` in `tokens/tokens.json` (then `npm run build:tokens`). Nothing else references the family name.

Current stack (unchanged value, now behind one name): `"Jost", "Tajawal", "IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", sans-serif`. The Arabic faces sit second so an Arabic fragment inside a Latin line still gets the approved Arabic face; the generic `sans-serif` ends the stack.

### Licence record

Jost: SIL Open Font License 1.1, "Copyright 2020 The Jost Project Authors (https://github.com/indestructible-type/Jost)", version 3.710 (checked in the shipped TTFs and the OFL.txt that Radiology and Account already vendor). The licence allows embedding, self-hosting and subsetting for any product and requires the copyright and licence text to travel with the files; fonts may not be sold on their own. The licence file must sit next to the font files in each product (`OFL.txt`). No external font CDN is used or allowed (see the Global Experience Standard).

This repository still ships NO font binaries (decision above, guarded by CI). Each product self-hosts the files; the recipe below is the shared standard so all products get the same subset.

### Self-host recipe (web)

Source: the upstream static TTFs (the `@expo-google-fonts/jost` npm package carries the same OFL TTFs). Subset to Latin including French and Spanish accents, the dose and lab symbols and the typographic punctuation, then WOFF2:

```
pyftsubset Jost_400Regular.ttf \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0152-0153,U+0178,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+20AC,U+2212,U+2264-2265,U+2030" \
  --flavor=woff2 --layout-features="kern,liga,tnum,locl,ccmp,mark,mkmk" \
  --output-file=jost-latin-400.woff2
```

Repeat for 500 and 600 (add 700 only if a product uses it). Measured result (W322): 400 = 8.9 KB, 500 = 9.9 KB, 600 = 9.9 KB (28.7 KB for three weights; the Latin variable WOFF2 is 26.6 KB but lacks the less-than-or-equal and greater-than-or-equal signs). All of e, accented vowels, n with tilde, inverted ? and !, c cedilla, oe ligature, the multiplication sign, degree, micro and plus-minus are present.

```css
@font-face { font-family: "Jost"; font-style: normal; font-weight: 400; font-display: swap;
  src: url("/brand/fonts/jost-latin-400.woff2") format("woff2"); }
/* repeat for 500 and 600 */
@font-face { font-family: "Jost Fallback"; src: local("Arial"); size-adjust: 97%;
  ascent-override: 110%; descent-override: 39%; line-gap-override: 0%; }
```

Use `"Jost", "Jost Fallback"` ahead of the rest of the stack in the product's own CSS if layout shift on first paint matters (the numbers are starting values from text-width measurements: Jost is 1 to 5 percent narrower than Arial; confirm per product with a CLS measurement).

Policy:
- `font-display: swap` for UI text (clinical text must never be invisible). Never `block`. `optional` is acceptable only for decorative marketing text.
- Preload only the 400 face, and only on the first-paint document of an app shell (one `<link rel="preload" as="font" type="font/woff2" crossorigin>`); do not preload 500 and 600 (they are needed after interaction or below the fold in most screens) and never preload on a route that does not render Latin text first.
- Same-origin only (`font-src 'self'`), hashed file names, long cache lifetime.

### Clinical readability notes (measured, see the W322 private findings)

- Jost digits are proportional by default (the digit 1 is about 25 percent narrower than 0). In dose fields, lab result columns, id columns, counters and anywhere numbers are compared by column, set `font-variant-numeric: tabular-nums` (utility class `kx-tnum` exists). Jost has a real `tnum` feature: every digit then measures the same width.
- Jost has no slashed or dotted zero and the digit 1 has no base; capital I, lowercase l and the bar are near identical (same as Plus Jakarta Sans and the system UI face). Do not rely on glyph shape to separate 0/O or 1/l/I in identifiers, barcodes or lot numbers: use `--kx-font-mono` for those, and keep Latin digits (D-Z).
- x-height is 0.46 em against 0.54 em for Plus Jakarta Sans: at 12 px Jost reads about 14 percent smaller. Keep clinical body text at 14 px or more; the 12 px token is for secondary captions.
- `line-height: normal` for Jost is 1.445 (Plus Jakarta Sans 1.26). Tokens use fixed leading so components do not change; avoid `normal` in fixed-height containers.

### Mobile adapter (React Native / Expo)

React Native has no font stacks and no `font-weight` mapping for custom faces: each weight is a separate family name. The generated `theme.ts` carries `font.latin = "Jost"` (an input, not a loadable name). The product maps it once, in its theme file:

```
const latin = { regular: "Jost_400Regular", medium: "Jost_500Medium", semibold: "Jost_600SemiBold", bold: "Jost_700Bold" };
```

and loads the faces with `useFonts` from the `@expo-google-fonts/jost` package (OFL; bundled in the binary, no network) before the splash hides. Numerals that align use `fontVariant: ["tabular-nums"]`. Business mobile already does this; the patient app uses Plus Jakarta Sans names in its theme file and needs the same map (a token swap plus the package and the SVG `fontFamily` in its pulse geometry), not a component change.
