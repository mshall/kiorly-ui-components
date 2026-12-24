# Forced colours and increased contrast: what is checked, what is a gap

Status measured 25 Dec 2026 (W259, W237 DS-14) with Chromium emulation (`forcedColors: "active"`, `contrast: "more"`) on the gallery.

## Checked in CI (`visual/forced-colors.spec.ts`, `visual` job)
- Every focusable control in the gallery keeps a focus outline of at least 2 px (focus uses `outline`, which forced-colors mode keeps; a `box-shadow` ring would not survive).
- Text inputs, selects and status pills keep a boundary (their own border or one of the three nearest ancestors).

## Gaps (not asserted, need a `src/` change by the component owner)
| Gap | Where | Why it matters |
|---|---|---|
| No `@media (forced-colors: active)` and no `@media (prefers-contrast: more)` rule in any shipped CSS | `src/styles`, `src/cards`, tokens | nothing adapts: system colours are applied by the browser only |
| Selected time slot is shown by background, border colour and font weight | `.kui-slots__slot[data-selected]` | in forced colours the colours are replaced, leaving weight only; add a non-colour cue (check mark, outline) |
| Command-palette selection is a background only | `.kx-palette li[aria-selected="true"]` | invisible in forced colours |
| Status pill dot and chart series are colour only | `.kui-pill__dot`, charts | the pill text carries the meaning (fine); chart series need patterns or labels |
| `--kx-focus` is not mapped to `Highlight` | tokens | the browser forces the colour anyway; mapping makes intent explicit |

Fixing these is out of scope for the CI and test tooling work that added the check; each fix should add its own assertion to the spec.
