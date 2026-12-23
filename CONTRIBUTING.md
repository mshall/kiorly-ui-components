# Contributing

1. Claim your paths (Clinic `_docs/LLM_HANDOFF.md` section 0b, mailbox). Work in your own worktree under `/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-ui-components/<agent>-<task>`, branch `<agent>/<task>`.
2. Search first: is it already here or in another Kiorly repo? Reuse or move it here; never copy.
3. New capability = additive. Extension points are documented in `docs/EXTENDING.md`. Breaking change = major version plus migration note.
4. Open a PR with normal title; merge on exact-head green; no force-push; no weakened gates; no secrets or real data.
5. Update the mailbox (Clinic `_docs/agent-mailbox/`) when you add or change a public export, so consumers can adopt.
6. Before you push: `npm run verify`. A public export change needs `npm run api:update`, a CHANGELOG line and the mailbox FYI. A new component also needs its unit tests, a place in the axe gallery (`test/a11y/a11y.test.tsx`) and its colour pairs in `scripts/check-contrast.mjs`.
7. Never add: user-facing words, icons or fonts, licensed template material, product data, secrets. The naming gate and gitleaks run on every PR.
8. Tokens: edit `tokens/*.json`, run `npm run build:tokens`, commit the generated files; never edit `src/generated` by hand.

