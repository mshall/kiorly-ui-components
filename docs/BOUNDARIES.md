# Shared UI boundaries (AH-D5)

`scripts/boundary-check.mjs` enforces the boundaries the architecture-hardening directive (section 18) asks of the shared UI package. It reads source only (no build), runs in the `typecheck` CI job (`npm run boundaries`, also part of `npm run verify`) and is covered by `test/boundary-check.test.ts` (negative fixtures for every rule).

| Rule | Meaning |
|---|---|
| B1/B3 | Each entry has a class in `scripts/boundaries.json`. A class lists the external packages it may import. `neutral` entries (core, i18n, tokens, strings, extensions, root) import no UI framework, even through a deep relative import. |
| B2 | `react-dom`, `react-native`, `expo`, `next` and any `@kiorly/*` package are forbidden everywhere: no web-only dependency in a native-capable entry, no product logic or product package in the shared UI. |
| B4 | A DOM global inside a neutral entry needs a `domAllow` entry with a reason and a `typeof` guard. An entry that no longer matches code fails (shrink-only). |
| B5 | Relative imports resolve and stay inside `src`. |
| B6 | Every tsup entry, `src/entries` file and JS package export is classified; manifest entries must exist (stale-manifest detection). |
| B7 | No runtime dependencies; peers and wildcard exports only from the allowlists. |
| B8 | Missing or invalid manifest, or an unknown class, fails closed. |

Changing a rule or adding an exception: edit `scripts/boundaries.json` in the same PR, with a reason. There is no skip flag. A new entry must be classified before it can merge. A native (`/native`) entry, when it is built (docs/WAVE3.md), gets its own class that allows no `react-dom` and no DOM globals.

This guard is source-level. Measured tree shaking and bundle budgets, and breaking-change detection on the public surface (`npm run api:check`), remain separate gates.
