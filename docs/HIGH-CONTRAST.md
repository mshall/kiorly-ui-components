# Forced colours and increased contrast: what is checked, what is a gap

Status measured 25 Dec 2026 (W259, W237 DS-14) with Chromium emulation (`forcedColors: "active"`, `contrast: "more"`) on the gallery.

## Checked in CI (`visual/forced-colors.spec.ts`, `visual` job)
- Every focusable control in the gallery keeps a focus outline of at least 2 px (focus uses `outline`, which forced-colors mode keeps; a `box-shadow` ring would not survive).
- Text inputs, selects and status pills keep a boundary (their own border or one of the three nearest ancestors).

## Fixed in W279 and asserted in `visual/forced-colors.spec.ts`
All rules live inside `@media (forced-colors: active)` or `@media (prefers-contrast: more)`: normal-mode visuals are unchanged (a spec asserts it).
| Was a gap | Now (forced colours) | Now (prefers-contrast: more) |
|---|---|---|
| Selected time slot: background, border colour, weight only | `Highlight` / `HighlightText` plus a check mark before the label | check mark and bold weight |
| Command-palette selection: background only | `Highlight` / `HighlightText` plus a 2 px inset outline (`shell.css` and `static/kiorly-shell.css`) | 2 px inset outline, semibold |
| Pill dot: background colour only | dot drawn in `CanvasText` (the pill text carries the meaning) | 1 px ring in the text colour; pill border at full strength |
| Chart series: colour only (`--kui-chart-n`) | per series `data-series` index: a system colour, hollow or solid bars, a distinct dash pattern per line, donut arcs in distinct system colours; markers keep their four shapes and the legend names every series | grid and tick text at full strength, bar outline |

## Still open
| Gap | Why |
|---|---|
| `--kx-focus` is not mapped to `Highlight` | the browser forces the focus colour anyway; mapping only makes the intent explicit |
| Manual review in a real Windows high-contrast theme | the spec uses Chromium emulation (`forcedColors: "active"`), which proves the rules apply, not how every theme looks |
