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
- Fonts: the gallery uses the system font stack so no binary font enters the public repo (see FONTS.md).
- A baseline change in a PR must be explained in the PR body (which component, why).
- Determinism checks: the job runs twice in CI and fails if the two runs differ.

Status: the gallery, Playwright config, `visual` and `visual-update-baselines` workflows are in. Until the first baselines are committed, `visual` reports a notice and passes without comparing (bootstrap); once any PNG exists in `visual/baselines/` a missing or different image fails. The first baselines come from running the manual workflow on a PR branch (it can only be dispatched once its file is on main).

## Done when
Gallery builds, two stable runs agree, the manual update workflow produced one reviewed baseline commit, and the job is listed in `ci-required`.
