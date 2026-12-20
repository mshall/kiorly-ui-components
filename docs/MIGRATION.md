# Migration plan (to run AFTER the separation PRs finish)

Nothing here is executed yet. Product repositories are untouched by this foundation PR. Each step below is its own small PR in the product repository, authored and merged by that repository's owner agent under the normal claims and mailbox protocol (Clinic `_docs/LLM_HANDOFF.md` section 0b).

## Preconditions (all must hold before step 1)
1. Separation PRs for the repository are merged (marketplace first: no UI PR on marketplace until the coordinator lifts the hold).
2. `kiorly-ui-components` has released the version the step needs (tag, tarball, checksum, changelog).
3. The product has a green baseline on `main`, and a visual or e2e check that covers the screens it will touch.

## Per-step procedure (same for every repository)
1. Claim the paths; work in your own worktree from fresh `origin/main`.
2. Add the pinned package (release tarball under `vendor/`, like the other libraries; lockfile committed).
3. Replace one family at a time (tokens first). Delete the local copy in the same PR: `node node_modules/@kiorly/ui-components/scripts/consumer-check.mjs` must pass, and that step is added to the product's CI so a copy cannot come back.
4. Keep product behaviour: status text, labels and routes stay in the product; only markup, style and wiring come from the package. Wrap product-specific parts (for example the Clinic duplicate-patient phone check) around the shared component with slots, never inside it.
5. Run the product's full checks, the axe/RTL checks it already has, and a screenshot comparison in LTR and RTL, light and dark for the touched screens.
6. PR with exact-head green; author merges per the PR rules; mailbox FYI with the PR, pin and what others must do.
7. Rollback = revert the PR (the pin and the deleted copies come back together).

## Order, risk and owner

| Order | Repository (apps) | Families, in order | Risk | Owner (agent that owns the repo's claims) | Notes |
|---|---|---|---|---|---|
| 0 | workspace brand kit (`_brand`) | `tokens.json` and registry move here; `_brand` keeps only brand assets and re-exports | Low | brand/workspace agent | Must go first: removes the second source of truth. Keep `vendor-cards.cjs` working until step 7 |
| 1 | Pharmacy web | tokens, bridge, digits, deploy banner logic, page title, card kit files, logo, unified sign-in | Low | Pharmacy agent | Smallest app with the most byte-identical copies (13 flagged by `consumer-check` today) |
| 2 | Lab web | same set as Pharmacy, plus charts later | Low | Lab agent | Same shape as Pharmacy; do right after it |
| 3 | Clinic web (+ Nurse, docs app) | tokens (web and docs app), bridge, digits, shell kit, card kit, logo, sign-in, then Button, TextField, PhoneField wrapper around the conflict-aware field, status pills via a `clinic.appointments` plugin, states | Medium to high | Clinic UI agent | 786 source files; a push to `main` deploys the live pilot: code PRs carry `[skip ci]` and ship only through the authorised deploy workflow; no live data is touched (UI only) |
| 4 | Account (Passport UI, home, site, identity-provider dev app, login package) | tokens (including the dev app copy), digits, logo, unified sign-in; static site gets `tokens.css` and `styles.css` | Low to medium | Account agent | Sign-in pages are security-sensitive: UI-only change, keep the existing e2e and MFA-gate tests green |
| 5 | Dental and Radiology static web (via the vertical framework) | tokens, cards, paper, shell CSS/JS from the `/static` bundle (wave 2) | Medium | vertical framework agent | No bundler: the framework package copies the package CSS at build; remove `kiorly-ui.css` duplication in the framework, then re-pin both products |
| 6 | Marketplace ops, then web, then widget, then mobile | ops and web: tokens, bridge, digits, states, Button, shadcn layer, status pills, slot picker; widget: tokens only; mobile: tokens only | Medium | marketplace UI agent | LAST, and only after the separation hold is lifted; widget and mobile have the smallest surface |
| 7 | Staff app, business app (Expo) | tokens/`theme.ts` first; `/native` components when wave 3 ships | Medium | mobile agent | RN components wait for the `/native` design |
| 8 | Landing pages and `_marketing` kit | tokens only | Low | marketing agent | Licensed effects stay in the private premium repository; it consumes this package's tokens |

## Exit criteria per repository
- `consumer-check` is a required step of its CI and passes.
- Zero local copies of tokens, bridge, digits, and of every family moved so far.
- Its own e2e/axe/RTL checks are green at the exact merged head.
- The repository's claims row and mailbox carry the pin and the next family queued.

## Not in the plan (flagged to other lanes)
API clients, `errors.ts`, OIDC and Passport token helpers duplicated across apps are not UI; they belong to the backend components / SDK lane.
