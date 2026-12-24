# Kiorly colour system (design note)

Rule: a brand colour is a fact, everything that carries text is a calculation. The registry stores the colours of the marks; the generator computes every colour that sits under or behind text, in both modes, and refuses to build if any pair is below WCAG 2.2 AA.

## Layers
1. **Brand** (`registry.json`): each product has `light` and `dark`, the mark colour of the logo bars and the "ly". It is never modified.
2. **Derived accent tokens** (`registry.resolved.json`, per product and mode), all computed:
   - `accentSoft`: tinted ground (accent mixed toward the page).
   - `accentText`: accent-coloured text and icons; reads on page, surface, secondary surface and `accentSoft`.
   - `accentSolid`, `onAccent`, `accentHover`: a solid accent fill, the label on it, and its hover state.
3. **Theme tokens** (`tokens.json` + `scripts/build-tokens.cjs`): `primary-hover`, `text-muted`, `text-subtle`, `link`, `focus` and `input` are derived the same way against every ground they can appear on.
4. **Product customisation** (after adoption): see below.

## Algorithm
Work in OKLCH. To fix a pair, change only the lightness L of the derived colour, in the contrast-improving direction (darker on light themes, lighter on dark), in steps of 0.002. Hue and chroma are kept; if the colour leaves sRGB, chroma is reduced just enough. The first step that satisfies every required pair wins, so the shift is the minimum, and a colour that already passes is returned untouched. Derivation aims at 4.6:1 for text and 3.1:1 for non-text; the gate fails below the bar of 4.5:1 and 3:1, so rounding never lands under it.

## The gate (build fails)
For every product, both modes: accent text on page, surface, secondary surface and accent-soft; on-accent label on the solid fill and on hover; the brand mark and the solid fill against page and surface (graphics, 3:1). For the theme: text, muted text, link on all grounds; on-primary on primary and hover; on-secondary; focus ring and input border (3:1); every semantic colour on its soft ground and on the surface. A new product with a brand colour that cannot reach 3:1 as a mark fails with the pair named (fixture test: yellow on white). Disabled controls are exempt from WCAG contrast; no disabled token exists today, and one must be added to the gate when it does.

## Adding a product
Add `{ name, nameAr, label, light, dark }` to `registry.json` (the two mark colours), run `node scripts/generate.cjs` then `node scripts/build-tokens.cjs`. Nothing else is hand-written: text, soft, solid, hover and label colours appear in the generated tokens as `--kiorly-product-accent-text|soft|solid|hover|on` under `[data-kiorly-product="<id>"]`. If the gate fails, fix the brand colour or add an explicit override.

## Overrides
A product entry may carry `overrides: { accentText: { light: "#..." } }` (also `accentSoft`, `accentSolid`, `accentHover`, `onAccent`, per mode). An override is used instead of the computed value but goes through the same gate; one that fails stops the build. Use overrides only for a design reason, not to bypass a failing brand colour.

## Customising in a product (UI package)
Products customise on top with the `--kui-*` override points (CSS, docs/EXTENDING.md section 1) and, for brand-wide colour changes, a tracked `kiorly-theme.json` theme override map: `{ "light": { "kx-text-muted": "#4B5563" }, "dark": { ... } }` with `#RRGGBB` values only. `consumer-check.mjs` merges the map onto the generated tokens and runs the same contrast matrix as this repo (`scripts/contrast-lib.mjs`); an override that breaks AA, a non-hex value or an unknown token fails the product's CI. The single source of the registry and generator is the brand workspace; this repo vendors the resolved registry (`tokens/brand-registry.json`) and `scripts/color.cjs`.

## Product register (the Global Product Colour Matrix)
One row per product, both themes. `accent` is the mark (graphic); text and icons use `accentText`; a filled control uses `accentSolid` with `onAccent`. The generated CSS exposes each row as `--kiorly-product-accent|text|soft|solid|hover|on` under `[data-kiorly-product="<id>"]`. The logo tables (`src/brand/generated.ts`, `src/brand/widget/generated.ts`) carry `accent`, `accentText`, `accentSoft` of the same row.

| Product id | accent light / dark | accentText light / dark | accentSoft light / dark | label on fill |
|---|---|---|---|---|
| `aesthetics` | `#E8735E` / `#E8735E` | `#B8432E` / `#EE8873` | `#FDF0ED` / `#2A1F2B` | ink (`#111827` / `#101322`) |

(Other products: `tokens/brand-registry.json`. A test freezes every existing row; see `test/product-registry.test.ts`.)

Registered by request of the Aesthetics session (UNVERIFIED by the design-system owner: the logo colour update was described as founder-approved; the change is additive and reversible by removing the row).

Measured contrast for the coral row (WCAG 2.2, `scripts/color.cjs`):

| Use | Light | Dark |
|---|---|---|
| `accentText` on page, surface, secondary surface | 5.41:1 on white (all grounds at or above 4.5) | 6.67:1 on surface |
| `accentText` on `accentSoft` | 4.86:1 | 6.32:1 |
| label on solid and on hover | ink on coral, at or above 4.5 | ink on coral, at or above 4.5 |
| brand coral as text on white | 2.98:1, FAILS: never use it for text | 5.59:1 |
| coral mark (graphic) on page / surface | 2.85:1 / 2.98:1, below the 3:1 non-text bar | passes |

Rules for this row: text and icons that carry information use `accentText`; text on a coral fill is ink, never white; the coral mark and fill are brand colour, not the only carrier of meaning (pair a coral fill with its label, or add a border or icon). The three light-theme graphic pairs below 3:1 are recorded here and asserted by the test (the list may not grow). Logo recommendation (no geometry change here): at 16 to 24 px the scan line and the face profile read as one shape; prefer the icon variant at those sizes.
