# Architecture

Status: foundation (0.1.0). Evidence date: 20 Dec 2026 (audit of the Kiorly product repos, see `AUDIT.md`).

## 1. Decisions taken from the audit

| Question | Decision | Evidence |
|---|---|---|
| Framework target | **React 19 on the web is the primary target**; the same tokens and headless logic serve **React Native** (Expo) and **framework-free static pages**. | Marketplace web and ops, Clinic, Pharmacy, Lab and the Passport UI are React 19 + Vite + Tailwind 4 + Radix + cva. The patient and staff mobile apps and the business app are Expo / React Native 0.88 (they already import the generated `theme.ts`). Dental and Radiology staff web, the Account landing and the booking widget are static HTML + CSS + vanilla JS. Nothing uses Next.js; the marketplace web does Vite SSR, so every component must render on the server. |
| Styling mechanism | **Plain CSS in `@layer kiorly-ui` over the `--kx-*` tokens.** No Tailwind, no CSS-in-JS, no runtime style injection. | Tailwind 4 is used by the web apps but not by the static or React Native targets. A CSS file works on all three; the Tailwind preset and the shadcn bridge are shipped for the apps that want them. |
| Radix | Not a dependency of the first wave. Overlay components (Dialog, Popover, Menu, Select) will use Radix as an optional peer in wave 2. | All React web apps already ship Radix; Pharmacy and Lab hand-roll about 70 `role="dialog"` files, which is the accessibility risk wave 2 removes. |
| Token prefix | Keep `--kx-*` (260 variables, byte-identical in five web apps and the static apps) and the `--kiorly-*` aliases. Component hooks are `--kui-*`. | Founder/coordinator decision (21 Dec 2026): the `--kx-*` prefix is kept; any rename would be a future MAJOR and is not planned. Renaming the token contract would be a MAJOR change for no user benefit. `kx` is the existing contract prefix, not the retired brand word. |
| Distribution | One package, `@kiorly/ui-components`, with an exports map of subpaths. Pinned by **release tarball** (default) or **commit SHA**. | Existing Kiorly libraries are consumed as pinned `.tgz` files under `vendor/`. Some product Dockerfiles install with `--ignore-scripts`, which would skip a git dependency's `prepare` build, so the tarball is the default and the SHA is for work in flight (section 5). |

## 2. Layers and package layout

```
tokens/                 source of truth: tokens.json + brand-registry.json  (input of scripts/build-tokens.cjs)
src/generated/          GENERATED, committed, checked in CI: tokens.css, tailwind-preset.cjs, theme.ts, shadcn-bridge.css
src/core/               framework-free helpers: cx, direction, applyTheme
src/i18n/               numerals, digit normalisation (no import-time side effects)
src/extensions/         plugin registry (status tones, variants, defaults, RTL languages), framework-free
src/headless/           behaviour and a11y wiring with no markup and no style: Slot, useField, useControllableState
src/react/              styled React DOM components built ON the headless layer + provider
src/styles/             components.css (one @layer, logical properties, tokens only)
src/entries/            one file per public entry point (the exports map)
api/surface.json        committed public API snapshot (checked in CI)
scripts/                build, gates, consumer-check
docs/                   this folder
```

Dependency direction is one way: `tokens` -> `core` -> `i18n` / `extensions` -> `headless` -> `react` -> (future) `patterns`. A lower layer never imports a higher one. A product can stop at any layer: tokens only (Dental static pages), headless only (a product with its own look), or the styled components.

Layers added in 0.2.0 and planned, same rules (see `AUDIT.md` for the ranking):
- `patterns/` (built in 0.2.0: SlotPicker, SignInShell, AppShell; next: deploy-version banner, logo): compositions that more than one product repeats. Built from `react/` and `headless/`, with slots for product content. The ported card kit keeps its own class prefixes (`kc-*`, `kx-rail*`) so existing markup keeps working; new components use `kui-*`.
- `native/` (wave 3): React Native components for the Expo apps over the same tokens and headless logic. Same prop names and the same variant names as the web components.
- `static/` (built in 0.2.0): the framework-free CSS (and two small vanilla scripts) for Dental, Radiology and the Account pages, so the vertical framework stops carrying its own copy. Each page imports the files it needs; the same tokens drive all targets.

## 3. Public API

The public API is exactly: the exports map, the named exports of each JS entry, the `.kui-*` class names, the `--kui-*` override points and the `--kx-*` / `--kiorly-*` / `--kl-*` token variables in the shipped CSS. `api/surface.json` is the snapshot; CI (`public-api`) fails on any difference and says whether it is a removal (MAJOR, migration note) or an addition (MINOR, run `npm run api:update`, add a changelog line). Deep imports into `dist/` or `src/` are not API and are blocked by the exports map.

| Entry | Contents |
|---|---|
| `@kiorly/ui-components` | framework-free: core, numerals, registry, token helpers |
| `/react` | components (Button, StatusPill, states, TextField, PhoneField, SelectField, Dialog, Sheet) and provider |
| `/patterns` | SlotPicker, SignInShell, AppShell |
| `/cards`, `/shell`, `/dashboard` | the card kit, shell pieces (rail, palette, density) and the dashboard engine moved from the per-product copies |
| `/headless` | `Slot`, `useField`, `useControllableState` |
| `/extensions` | `createRegistry`, plugin types |
| `/core`, `/i18n`, `/tokens` | the same pieces on their own |
| `/tokens.css`, `/styles.css`, `/cards.css`, `/paper.css`, `/shell.css`, `/shadcn-bridge.css`, `/tailwind-preset` | CSS and preset |
| `/static/*` | framework-free bundle (CSS and two small vanilla scripts) for Dental, Radiology and static Account pages |

## 4. Targets and requirements

- **React**: peer `>=18.3` (the apps are on 19.3). No `forwardRef` reliance on 19-only features; `Slot` handles the ref difference.
- **SSR**: no `window` or `document` access during render or at import. Verified by `pack-smoke` (renders to a string from the packed tarball).
- **Browsers**: evergreen. CSS uses `@layer`, logical properties, `:focus-visible` and `color-mix()`.
- **Right to left and Arabic**: layout uses only logical properties (a test fails on `left` / `right` / `margin-left`, with one documented exception). Directional icons opt in to mirroring with `data-flip-rtl`. Numbers, e-mail, phone and codes stay left to right inside RTL text (`direction="ltr"` on fields, `unicode-bidi: plaintext`). `--kx-font` switches to the Arabic family and the Arabic line height from `[dir="rtl"]` / `lang="ar"`.
- **Numerals**: Western digits 0-9 everywhere (founder decision, 28 Nov 2026) unless the user chose otherwise: `installWesternDigits()` once in the app entry; `PhoneField` normalises as the user types.
- **Dark and light**: `data-theme="light|dark|auto"` or `.dark` on the root; components read semantic tokens only, never a raw colour.
- **Accessibility** (WCAG 2.2 AA): native elements first; visible text for every status, loading and error state (colour is never the only signal); 44px minimum touch target from `--kx-touch-min`; `:focus-visible` ring from `--kx-focus`; reduced motion collapses durations; errors are `role="alert"`, loading is `role="status"`; icon-only controls need an accessible name (dev warning).
- **Colour is derived and gated, not hand-picked**: brand mark colours are facts, every colour that carries text (accent text, soft ground, solid fill, hover, labels, muted text, link, focus) is computed in OKLCH by a minimal lightness shift and the build fails below AA (docs/COLOUR-SYSTEM.md). No component works around a failing token.
- **Shared wording once**: words that are the same in every product (common actions, generic states, status labels, sign-in, deploy banner, file and date fields) are default string packs (English, Arabic) in `src/strings`, overridable through the plugin registry, the provider or a component's `strings` prop. Words that are domain-specific stay with the product, passed as props. Keys are public API.
- **No network, storage, cookies, secrets or real data** in this package. Examples and tests use synthetic values.

## 5. Consumption and versioning

Semver. 0.x while the first products adopt it (a MINOR may break, always with a migration note); 1.0.0 after two products run it in production, then breaking = MAJOR only.

Pin one of:

1. **Release tarball (default for anything that builds in Docker or CI).** Tag `vX.Y.Z` -> the `release` workflow verifies, packs and attaches `kiorly-ui-components-X.Y.Z.tgz` plus `SHA256SUMS.txt` to a GitHub release. The product records it like the other libraries: `"@kiorly/ui-components": "file:../../vendor/kiorly-ui-components-X.Y.Z.tgz"` (or the release URL) and commits the lockfile with the integrity hash.
2. **Commit SHA (work in flight).** `"@kiorly/ui-components": "github:mshall/kiorly-ui-components#<40-char sha>"`. `prepare` builds on install. It does NOT work with `npm ci --ignore-scripts`; use the tarball there.

Never a floating branch or tag range. Upgrading = a PR in the product that changes the pin, runs its tests and reads the changelog.

Every product repo adds one CI step, `node node_modules/@kiorly/ui-components/scripts/consumer-check.mjs`, which fails when a tracked file is a byte-identical copy of something that now lives here (the list is `scripts/known-copies.json`, hashes only). That is the "no duplicate of any file in a consumer" gate.

## 6. Quality gates (all on free GitHub Actions)

| Job | What it proves |
|---|---|
| `tokens` | `src/generated` equals what `tokens/*.json` generates (no hand edits) |
| `typecheck` | strict TypeScript, `noUncheckedIndexedAccess` |
| `unit` | behaviour of every component and helper (roles, ARIA, keyboard-relevant attributes, variants, slots, registry rules) |
| `a11y` | axe-core over a gallery of every component in LTR light, RTL dark and RTL light; WCAG contrast of every token pair the components use, in light and dark |
| `public-api` | the built package equals `api/surface.json` |
| `pack-smoke` | the packed tarball installs in a scratch project; ESM, CJS, SSR render and the CSS entries all resolve |
| `naming` | Kiorly names only; no secrets files, fonts, images, archives or other licensed-asset-shaped files in a public repo; CSS prefix discipline |
| `secrets` | gitleaks over the full history |
| `ci-required` | the single required check: every job above succeeded (a skipped or cancelled job fails it; unit-tested) |

Visual regression (wave 2, still free): a static gallery page built from the shipped CSS and server-rendered component markup (no bundler), screenshotted by Playwright on `ubuntu-latest` for LTR/RTL x light/dark, compared against baselines committed in the repo. Baselines are regenerated only by a manual `workflow_dispatch` run that uploads them as an artifact for a maintainer to commit, so a platform font change cannot silently rewrite them. The gallery uses system fonts (no font files are allowed in this public repo), and the threshold is a small pixel ratio per image. Until then the DOM, axe and contrast layers above are the guard.

## 7. Naming rules

- Package `@kiorly/ui-components`. Components: PascalCase nouns (`StatusPill`, `EmptyState`). Hooks `useX`. Headless primitives are named for the behaviour (`useField`, `Slot`).
- CSS classes `kui-<component>[__part]`; component state and variants are **data attributes**, not modifier classes: `data-variant`, `data-size`, `data-tone`, `data-status`, `data-loading`, `data-invalid`, `data-disabled`.
- Override points `--kui-<component>-<property>` (documented, additive). Tokens stay `--kx-*`.
- Props: `variant`, `size`, `tone`, `classNames` (per-part), `asChild`, slots named for the part (`startIcon`, `action`, `icon`, `spinner`), change events `onValueChange`. Booleans are positive (`loading`, `dot`), never `isX`.
- Product names appear only as data (`data-kiorly-product="clinic"`, plugin names `clinic.appointments`). The retired brand word never appears in a name, file or comment; the naming gate enforces it.
- No test ids in components: tests use roles and names, which also keeps the accessible name honest.

## 8. Deprecation policy

1. Mark `@deprecated <replacement>` in the types and CHANGELOG; the dev build warns once per process (never in production).
2. A deprecated name stays for at least **two MINOR releases and 60 days**, whichever is longer, and is removed only in the next MAJOR.
3. A removal or rename without that window needs a coordinator decision recorded in the PR.
4. Token variables follow the same rule: an old name becomes an alias (`--old: var(--new)`) for the window before removal.
5. `consumer-check` and `api:check` make the removal visible to every consumer before it ships.

## 9. Licensed and private material

This repository is public. It holds no licensed template effects, fonts, images or archives (the naming gate rejects those file types). Marketing effects derived from licensed templates stay in the private premium components repository, which builds on the tokens published here and consumes this package like any product.
