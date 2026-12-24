# Releasing

A release is a tag. Nothing is published to a registry; the artifact is a tarball on a GitHub release (free), pinned by products like the other Kiorly libraries.

## Steps
1. On `main` with green `ci-required` at the exact head: set `version` in `package.json`, move the CHANGELOG "unreleased" heading to the version and date, `npm run api:update` if the surface changed intentionally, commit.
2. **Dry run first (no release is created):** Actions > `release-dry-run` > Run workflow on `main`. It runs `npm run verify`, packs, prints the tarball's file list and SHA-256, and uploads the tarball as a workflow artifact. Check: only `dist/`, `api/surface.json`, `scripts/consumer-check.mjs`, `scripts/contrast-lib.mjs`, `scripts/known-copies.json`, docs, README and CHANGELOG are inside; the checksum is stable across two runs of the same commit apart from the tarball timestamp metadata.
3. Tag `vX.Y.Z` (must equal `package.json` version; the workflow fails otherwise) and push the tag. The `release` workflow verifies again, packs and creates the release with `kiorly-ui-components-X.Y.Z.tgz` and `SHA256SUMS.txt`.
4. Announce in the Clinic mailbox (type FYI): version, what changed, public API diff (`api/surface.json` added/removed), migration notes for any breaking change.

## Pre-release (candidate) then stable
For a larger jump (several minors untagged, new consumers) tag a candidate first: set `version` to `X.Y.Z-rc.N` (the tag `vX.Y.Z-rc.N` must equal it), dry run, tag, and adopt it in ONE consumer (pin the tarball, run its axe, RTL and visual checks). Then a second commit sets `version` to `X.Y.Z` and the stable tag follows the same steps. Tags are additive: a candidate tag is never moved, deleted or reused, a fix is `-rc.N+1`. The workflow marks any tag with a hyphen as a GitHub pre-release.

## Evidence recorded for each release
Exact commit SHA with `ci-required` green at that SHA and the `visual` run on the same tree; dry-run tarball SHA-256 (must equal the release asset); `npm audit` (0 vulnerabilities), runtime dependency list (none, peers only), SBOM, attestation verified with `gh attestation verify <tgz> --repo mshall/kiorly-ui-components`; tarball file list inside the allow-list (no fonts, images or vendor assets).

## Consumer side
Download the tarball into the product's `vendor/`, add `"@kiorly/ui-components": "file:../../vendor/kiorly-ui-components-X.Y.Z.tgz"`, commit the lockfile, add the `consumer-check` CI step. Verify the checksum against `SHA256SUMS.txt` in the PR description.

## Rollback
Pin the previous tarball. Never move or delete a published tag; publish a fixed patch version instead.
