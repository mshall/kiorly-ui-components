# kiorly-ui-components

Shared UI components for every Kiorly product (web, staff, mobile web): tokens, headless primitives, variants and slots, RTL and accessibility built in.

## Rule (founder, 20 Dec 2026, platform-wide)
Anything needed in more than one place is written **once here** and consumed by a pinned version or SHA. No copies, no generated copies as a target state, no per-repo re-implementation. Before writing new code in a product repo, search here and the other Kiorly repos; if it exists, use it; if it should exist, add it here.

## Principles
- **Extensible by design:** small stable core, documented extension points, additive changes. A product that needs more flexibility extends through an extension point; it never forks or copies.
- **Scalable:** semver (breaking change = major), changelog, deprecation window for removals inside the package API, public API limited to the exports map.
- **Quality gates in CI:** typecheck, unit tests, public-API check, naming gate (Kiorly names only), gitleaks, no duplicate of any file in a consumer.
- **Public repository:** no secrets, no real data, no licensed third-party assets (licensed templates live in the private kiorly-premium-components repo), no private findings.

Scope: design tokens, components, patterns used in more than one place. Marketing effects based on licensed templates stay in the private kiorly-premium-components repo and build on the tokens published here.

## Contributing
See CONTRIBUTING.md.
