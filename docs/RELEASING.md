# Releasing

A release is a tag. Nothing is published to a registry; the artifact is a tarball on a GitHub release (free), pinned by products like the other Kiorly libraries.

## Steps
1. On `main` with green `ci-required` at the exact head: set `version` in `package.json`, move the CHANGELOG "unreleased" heading to the version and date, `npm run api:update` if the surface changed intentionally, commit.
2. **Dry run first (no release is created):** Actions > `release-dry-run` > Run workflow on `main`. It runs `npm run verify`, packs, prints the tarball's file list and SHA-256, and uploads the tarball as a workflow artifact. Check: only `dist/`, `api/surface.json`, `scripts/consumer-check.mjs`, `scripts/contrast-lib.mjs`, `scripts/known-copies.json`, docs, README and CHANGELOG are inside; the checksum is stable across two runs of the same commit apart from the tarball timestamp metadata.
3. Tag `vX.Y.Z` (must equal `package.json` version; the workflow fails otherwise) and push the tag. The `release` workflow verifies again, packs and creates the release with `kiorly-ui-components-X.Y.Z.tgz` and `SHA256SUMS.txt`.
4. Announce in the Clinic mailbox (type FYI): version, what changed, public API diff (`api/surface.json` added/removed), migration notes for any breaking change.

## Consumer side
Download the tarball into the product's `vendor/`, add `"@kiorly/ui-components": "file:../../vendor/kiorly-ui-components-X.Y.Z.tgz"`, commit the lockfile, add the `consumer-check` CI step. Verify the checksum against `SHA256SUMS.txt` in the PR description.

## Rollback
Pin the previous tarball. Never move or delete a published tag; publish a fixed patch version instead.
