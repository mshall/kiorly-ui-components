# Contributing

1. Claim your paths (Clinic `_docs/LLM_HANDOFF.md` section 0b, mailbox). Work in your own worktree under `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-ui-components/<agent>-<task>`, branch `<agent>/<task>`.
2. Search first: is it already here or in another Kiorly repo? Reuse or move it here; never copy.
3. New capability = additive. Extension points are documented in `docs/EXTENDING.md`. Breaking change = major version plus migration note.
4. Open a PR with normal title; merge on exact-head green; no force-push; no weakened gates; no secrets or real data.
5. Update the mailbox (Clinic `_docs/agent-mailbox/`) when you add or change a public export, so consumers can adopt.
6. Before you push: `npm run verify`. A public export change needs `npm run api:update`, a CHANGELOG line and the mailbox FYI. A new component also needs its unit tests, a place in the axe gallery (`test/a11y/a11y.test.tsx`) and its colour pairs in `scripts/check-contrast.mjs`.
7. Never add: user-facing words, icons or fonts, licensed template material, product data, secrets. The naming gate and gitleaks run on every PR.
8. Tokens: edit `tokens/*.json`, run `npm run build:tokens`, commit the generated files; never edit `src/generated` by hand.

## What may live in this public repository
- Generic, reusable UI: tokens, primitives, components, built-in product registry rows for products that have shipped publicly.
- Never here: configuration, names, colours, logos, copy, fixtures, screenshots or stories of an unreleased or private product, nor logic, algorithms or methods that belong to a private repository. A private product registers its own brand config at runtime with `registerProductBrand` (docs/COLOUR-SYSTEM.md) and keeps the data in its own repository. Do not duplicate a generic component there either: consume it from here.
- Before a public release: run the IP exposure gate locally, then tag.
  ```bash
  KIORLY_IP_DENYLIST_FILE=/private/path/denylist.txt npm run build && node scripts/ip-exposure-gate.mjs --dir dist --dir api --dir docs
  npm pack --ignore-scripts && node scripts/ip-exposure-gate.mjs --no-tracked --tarball kiorly-ui-components-*.tgz
  ```
  The denylist stays outside every repository (a text file, one term per line; `node scripts/ip-exposure-gate.mjs --hash-terms <file>` makes a hashed form for sharing; a hash of a short common word is guessable, so keep such words in the text form). In CI the denylist is the `KIORLY_IP_DENYLIST` repository secret; set the repository variable `KIORLY_IP_GATE_REQUIRE=true` to make a missing secret fail non-PR runs and releases. Other Kiorly public repositories adopt the same script or the composite action `.github/actions/ip-exposure-gate` (pin by SHA).
