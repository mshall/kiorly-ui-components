# Clinical orientation guard

Clinical laterality (left or right limb, eye, tooth quadrant) and imaging orientation (radiological convention) are **never mirrored** in right-to-left layouts, in any language. The shared package must not change what a clinician reads as left or right.

## Contract
- Content that carries laterality or imaging orientation is tagged `data-clinical-orientation="<what>"` and declares `dir="ltr"` itself. Imaging viewports also use `data-imaging`.
- Shared components may place such content in their slots (button label, pill text, empty-state description, field label, dialog body, shell rail) but must not mirror, rotate or re-order it.
- Direction icons (arrows, chevrons) opt in to mirroring with `data-flip-rtl`. Nothing else mirrors.

## Guards (W259)
- `test/clinical-orientation.test.ts` (unit job): every mirroring or rotating rule in `src` targets `[data-flip-rtl]` or a listed, reviewed exception. A new rule that does neither fails.
- `visual/orientation.spec.ts` (`visual` job): renders tagged content in the shared components' slots in LTR and RTL and fails when the direction, writing mode or accumulated transform of a tagged element differs, or a reflection is present. A seeded flipped element proves the guard is not vacuous.
- Products reuse `visual/lib/orientation.ts` (`orientationSnapshot`, `orientationDiff`) in their own Playwright run for their screens (odontogram, body chart, imaging viewer).

This guard checks the shared package only. It is not clinical validation: a product's own laterality logic needs its own clinical review.
