# Visual regression on free CI (plan, not yet built)

Goal: catch an unintended pixel change in any shared component before it reaches a product, with no paid service and no baseline images that cannot be reviewed.

## Approach
- A static gallery page (`gallery/index.html`, built by Vite from the same components the axe test renders) shows every component and variant, in both directions (LTR, RTL) and themes (light, dark), plus the card kit and the `/static` pages. No product data, no fonts from outside, no network.
- Playwright (Chromium only, pinned version, `--font-render-hinting=none`, fixed viewport and device scale factor, animations disabled via `prefers-reduced-motion` and `reducedMotion: "reduce"`) takes one screenshot per gallery section and compares with `toHaveScreenshot` (threshold 0.1 percent of pixels).
- Baselines are PNG files committed under `visual/baselines/`, generated on the CI runner image (`ubuntu-latest`, same container as the check) so local font differences never cause diffs. Developers do NOT generate baselines locally.
- Workflow `visual` (pull request): installs Chromium with the pinned Playwright, runs the comparison, uploads the diff images as an artifact on failure. It is a plain job and is added to `ci-required` only after two weeks of stable green runs.
- Workflow `visual-update-baselines` (manual `workflow_dispatch`, run on a branch): regenerates baselines and pushes a commit to that branch with the changed PNGs, so the reviewer sees old and new in the PR diff. It never runs on main and never auto-approves.
- Cost: free Actions minutes only (one Chromium job, about 2 to 3 minutes). Baseline size is bounded by sectioned screenshots (about 40 images, under 3 MB total); old baselines are replaced, not accumulated.

## Rules
- Each section is screenshotted alone (the other sections are hidden first): layout heights are fractional, so a section added above would otherwise shift the rounded screenshot size of those below it by 1 px.
- Fonts: the gallery uses the system font stack so no binary font enters the public repo (see FONTS.md).
- A baseline change in a PR must be explained in the PR body (which component, why).
- Determinism checks: `visual-update-baselines` runs the comparison a second time against the images it just wrote and fails if they differ.

Status (W279): 120 screenshots (9 sections, with Tabs, Table and Combobox added, and the dialog x LTR/RTL x light/dark x phone 375, tablet 768, desktop 1280) with baselines under `visual/baselines/<viewport>/`. The `visual` job installs Chromium from a version-keyed cache, builds the gallery and compares on 4 workers; a missing or different baseline fails the job (the bootstrap skip is gone). The determinism proof (a second run against fresh baselines) lives in `visual-update-baselines`, not in every PR run. The section list is explicit in `visual/gallery.spec.ts`: a new gallery section gets a baseline by being added to that list and running `visual-update-baselines` on its branch.

## Done when
Gallery builds, two stable runs agree, the manual update workflow produced one reviewed baseline commit, and the job is listed in `ci-required`.

## Browser axe (W259)
`visual/axe.spec.ts` runs axe-core inside Chromium on the gallery with the WCAG 2.2 AA and best-practice rule tags, including `color-contrast` and `target-size`, which the jsdom test in `test/a11y` cannot evaluate (that test keeps contrast off; this run sits beside it). 3 viewports x LTR/RTL x light/dark, page and dialog checked separately (an open native modal makes the rest of the page inert and axe then skips it). Page-level rules that do not apply to a harness (one `main`, one `h1`, regions) are ignored. Known defects live in `visual/axe-known.json`: exempt for the exact rule, node and theme only, and the run fails when a listed defect no longer occurs, so the list can only shrink. A seeded low-contrast element and two 10 px targets prove the run reports failures. 0 violations means "none found in the gallery", not WCAG proof (a manual review is still required).
