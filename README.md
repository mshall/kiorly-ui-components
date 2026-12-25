# kiorly-ui-components

Shared UI components for every Kiorly product (web, staff, mobile web): tokens, headless primitives, variants and slots, RTL and accessibility built in.

## Rule (founder, 20 Dec 2026, platform-wide)
Anything needed in more than one place is written **once here** and consumed by a pinned version or SHA. No copies, no generated copies as a target state, no per-repo re-implementation. Before writing new code in a product repo, search here and the other Kiorly repos; if it exists, use it; if it should exist, add it here.

## Principles
- **Extensible by design:** small stable core, documented extension points, additive changes. A product that needs more flexibility extends through an extension point; it never forks or copies. See [docs/EXTENDING.md](docs/EXTENDING.md).
- **Scalable:** semver (breaking change = major), changelog, deprecation window for removals inside the package API, public API limited to the exports map. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Quality gates in CI (free Actions):** typecheck, unit tests, axe in LTR/RTL and light/dark plus token contrast, public-API snapshot, naming gate (Kiorly names only), gitleaks, packed-tarball smoke test, no duplicate of any file in a consumer, one required check `ci-required`. A pull request that changes only `*.md` or `docs/` skips the six build and test gates (change detection; `naming` and `gitleaks` still run, pushes to main always run everything).
- **Public repository:** no secrets, no real data, no licensed third-party assets (licensed templates live in the private kiorly-premium-components repo), no private findings.

Scope: design tokens, components, patterns used in more than one place. Marketing effects based on licensed templates stay in the private kiorly-premium-components repo and build on the tokens published here.

## Use (0.1.0)
```tsx
import "@kiorly/ui-components/tokens.css";   // once per app, first
import "@kiorly/ui-components/styles.css";   // component styles in @layer kiorly-ui
import { Button, StatusPill, EmptyState, TextField, PhoneField } from "@kiorly/ui-components/react";
import { installWesternDigits } from "@kiorly/ui-components/i18n";

installWesternDigits();                       // once, in the app entry
<Button variant="primary" loading={busy} loadingLabel={t("saving")}>{t("save")}</Button>
<StatusPill tone="success">{t("status.confirmed")}</StatusPill>
<PhoneField label={t("phone")} onValueChange={setPhone} />
```
Common wording (actions, states, statuses, sign-in, deploy banner, file and date fields) ships once as English and Arabic default packs and is overridable per product; only domain words live in the product's locale files (EXTENDING.md section 11). Set `dir`, `lang`, `data-theme` and `data-kiorly-product` on the root (`applyTheme` helps).

Pin a release tarball (default) or a commit SHA; see ARCHITECTURE section 5.

## Develop
```bash
npm install
npm run verify        # tokens check, typecheck, unit, build, a11y + contrast, public API, naming, pack smoke
```

## Docs
[ARCHITECTURE](docs/ARCHITECTURE.md) | [EXTENDING](docs/EXTENDING.md) | [AUDIT](docs/AUDIT.md) | [MIGRATION](docs/MIGRATION.md) | [CHANGELOG](CHANGELOG.md)

## Contributing
See CONTRIBUTING.md, including what may live in this public repository (generic UI only; private products supply their own brand config with `registerProductBrand`) and the IP exposure gate.
