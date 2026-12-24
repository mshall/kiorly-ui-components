# Changelog

Semver. While the version is 0.x a MINOR may contain a breaking change, and every one is listed under "Breaking" with a migration note. From 1.0.0 breaking = MAJOR only. Every release lists the `npm run api:update` diff (added / removed public names).

## Unreleased
### Added
- `/format` (D-Z formatting contract, `docs/FORMATTING-CONTRACT.md`): one pure, DOM-free and React-free entry for money (`formatMoney`, exact minor-unit `formatMoneyMinor`), numbers, percentages, quantities, clinical measurements, doses and ranges, dates, times, date-times, time ranges and appointment windows, phone numbers (`formatPhone`, `normalizePhone`), identifiers and free text (`latinizeText`). Latin digits 0-9 in ar, en, fr and es in every engine (results are normalised after `Intl`); separators, currency symbol and placement, date order, month names and 12 or 24 hour time stay locale-aware; Gregorian calendar forced; unknown input renders a fallback, never `NaN` or `0`. Also `resolveFormatLocale`, `bidiDirFor`, `isolate`, `stripBidiMarks`, `latinDigits`, `latinNumerals` and `createFormatter` (bound formatter with optional bidi isolation for receipts, PDFs and messages). Display only: nothing stored is changed.
- `/format-native`: React Native adapter (`createNativeFormatter` with embeddings, `nativeValueStyle`, `nativeLtr`, `probeIntl`), no `react-native` import.
- `scripts/numerals-guard.mjs` (bin `kiorly-ui-numerals-guard`, `npm run numerals`): flags direct `Intl.NumberFormat`, `Intl.DateTimeFormat`, `toLocale*String`, Arabic-Indic digit runs and `nu-arab` in non-test source, with a shrink-only per-file baseline (`--init`, `--tighten`, never raises). This repository's own baseline is 0 and is enforced in the existing unit job (`test/numerals-guard.test.ts`).
- `docs/FORMATTING-CONTRACT.md` (rules, per-language decision tables, bidi rules, adapters) and `docs/FORMATTING-ADOPTION.md` (per-product counts and first migration targets).
### Changed
- `CountUp` default formatter calls the contract (`formatNumber(n, "en-US")`); output unchanged.
### Breaking
- None. Additive; `/i18n` (`installWesternDigits`, `toWesternDigits`) is unchanged.

## 0.9.0-rc.2 (2026-12-26, pre-release)
### Added
- `/guides`: `GuideViewer` (role-filtered by personas, searchable, per-guide RTL, English fallback badge, draft badge, in-app deep links only) and the framework-free model (`guidesForPersonas`, `guideBlockFor`, `searchGuides`, `safeDeepLink`, `inlineSegments`, `toGuideLocale`, `isRtlGuideLocale`, `isGuideUnreviewed`). Moved from the Clinic Help Centre (KFB_VISUAL_GUIDES). No built-in copy: labels, personas, locale and link rendering (`renderLink`, for the product router) are props. Registry name `GuideViewer`; CSS `.kui-guides*`; contrast pair `link` on `surface`.

## 0.9.0-rc.1 (2026-12-26, pre-release)
Release candidate of 0.9.0. It is the first tag since 0.5.1 and therefore carries everything listed under 0.6.0 to 0.9.0 plus the accessibility fixes below. Nothing is added after the candidate except fixes found while a product adopts it. Stable `0.9.0` is the same code with the version line changed.
### Added
- Token `--kx-font-latin` (Tailwind key `kx-latin`): the single Latin typeface token (Jost first, same stack as before). `--kx-font` is now `var(--kx-font-latin)`; the computed value is byte-identical, so no visual change. `--kx-font-ar` and the RTL switch are untouched. Founder decision D-X. Rollback: revert `typography.stack` in `tokens/tokens.json`.
- `docs/FONTS.md`: Jost licence record (SIL OFL 1.1), self-host WOFF2 subset recipe, `font-display` and preload policy, clinical readability notes (tabular figures, confusable glyphs, x-height), mobile adapter. No font files are added to this repository.
### Fixed (accessibility, no API change)
- `ErrorState` request id (`.kui-state__detail`, `data-kind="error"`): text colour `--kx-text-muted` on `--kx-danger-soft` was 4.19:1; now `--kx-text`, 14.52:1 (WCAG AA 4.5:1). The known axe defect list is empty.
- Windows high contrast and `prefers-contrast: more`: selected slot, command palette selection, pill dot and chart series keep a visible boundary or pattern (rules only inside `@media (forced-colors: active)` and `(prefers-contrast: more)`; normal mode unchanged). Chart marks carry a `data-series` attribute (no visual change). Emulated in Chromium only; not verified in a real Windows high-contrast theme.
### Release tooling
- The release workflow attaches a CycloneDX SBOM and a build-provenance attestation next to the tarball and `SHA256SUMS.txt`; tags with a hyphen are published as GitHub pre-releases. Tarball content is unchanged by this.
### Breaking
- None since 0.5.1 beyond what each 0.x entry below lists (all additive).

## 0.9.0 (2026-12-25)
### Added
- `/react`: `Combobox`, a searchable single choice next to `SelectField` (WAI-ARIA editable combobox with a listbox popup: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; Down, Up, Enter, Escape, Alt+Down; disabled options skipped; groups; accent- and Arabic-mark-insensitive default filter or your own `filter`; async options through `filter={false}`, `onInputChange`, `loading`; clear button, empty state and result announcements with caller wording; never reacts to keys during IME composition; `name` posts the value in a form; `renderOption` slot and `classNames`). Component name `Combobox` for registry defaults. No dependency.

## 0.8.0 (2026-12-25)
### Added
- `/react`: `Table` (native `<table>` with caption, `scope`d headers and an optional `<th scope="row">` column; sortable header buttons with `aria-sort` on the active column, client sort (locale- and numeric-aware, empty last) or `sortMode="manual"`; optional row selection with named checkboxes or radios and a select-all with indeterminate state; sticky header; `density` compact / comfortable / spacious with `--kui-table-cell-padding-*`; `empty`, `error`, `loading` slots; `rowProps`, `classNames`). Component name `Table` for registry defaults.
- `/react` `Table` windowing extension point: `virtual={{ rowCount, offset, paddingStart, paddingEnd }}` sets `aria-rowcount`, `aria-rowindex` and spacer rows. No virtualization ships.
- `/headless`: `sortRows`, `compareSortValues` (pure, stable, non-mutating) and the types `SortDirection`, `SortValue`.

## 0.7.0 (2026-12-25)
### Added
- `/react`: `Tabs` (WAI-ARIA tabs: `tablist` / `tab` / `tabpanel`, roving tabindex, arrow keys that follow `dir`, Home and End, automatic or manual activation, horizontal or vertical, disabled tabs skipped, `keepMounted`, slots `startIcon` / `endAddon`, `classNames`). Caller-supplied wording only. Component name `Tabs` for registry defaults.
- `/headless`: `getRovingTarget` (pure keyboard-navigation helper, reused by later widgets).

## 0.6.0 (2026-12-24)
### Added
- `/strings`: opt-in French (`fr`) and Spanish (`es`) packs with exactly the English keys (75 each), plus `optInLocale`, `optInPack`, `optInLocales`, `shippablePack`, `reviewStatusOf`, `reviewManifest`. Nothing changes by default: `fr` and `es` still fall back to English until a product calls `optInLocale`.
- `review-status.json` (also `@kiorly/ui-components/review-status.json`): every fr and es key group is `UNREVIEWED`, reviewer `PENDING_ASSIGNMENT`. Ten keys are `gated: true` (sign-in security errors, the identity-verification hint, the unsaved-changes warning): their fr and es value is the English text until a native speaker AND the relevant professional review a translation. The neutral UI words are machine drafts (`MACHINE_DRAFT`).
- `test/locale-packs.test.ts`: key parity (missing and extra keys fail), placeholder parity, manifest partition, gated-keys-stay-English, default fallback unchanged.
- docs/EXTENDING.md section 11a (opt-in steps and how to consume the manifest).
### Breaking
- None. Additive; consumers that do not call `optInLocale` see no difference.

## 0.5.1 (2026-12-23)
### Fixed
- The published tarball now includes `scripts/prepare.mjs`: `prepare` runs on a `file:` install and the published files list had omitted it (npm install failed MODULE_NOT_FOUND).

## 0.5.0 (2026-12-23)
> Audit note (D-F, W48, 23 Dec 2026): two different tarballs carry the name 0.5.0. (1) The GitHub release asset of tag `v0.5.0` (commit `283d20a1`), sha256 `23245a821deb3a406a6e9d6dd806d2d30aad8fc84e0b164c3dfed9b68526adc9`, includes `./brand/preact`. (2) The file vendored in kiorly-marketplace as `vendor/kiorly-ui-components-0.5.0.tgz`, sha256 `a205449afb6df423e978d11114235ebef0cf62e51da54ce7dd28328e14842ee1`, is a pack of commit `ce41eb1c` (PR #8, before the tag; reproduced byte for byte), whose changelog still said "unreleased": it lacks `./brand/preact` (dist/brand-preact.*, the export map entry, api surface and the changelog line); every other file is identical. Neither is changed or re-published. Both omit `scripts/prepare.mjs` (fixed in 0.5.1; a `file:` TARBALL install still works with npm 11.12, MEASURED, a `file:` directory or git install runs `prepare` and needed the fix). Move consumers to the 0.5.1 release asset with a normal pin PR; no corrected version beyond 0.5.1 is needed.
### Changed
- Tokens regenerated from the derived, gated colour registry (brand workspace PR 421): accent text, soft, solid, hover and label colours are computed per product and mode; `text-muted`, `text-subtle`, `link` get a minimal lightness shift where they were under AA on a subtle ground; dark `primary-hover` is slightly deeper (white label now above 4.6). Brand mark colours are unchanged.
- Removed the `color-mix` hover and the text-colour product pill workarounds: the button hover is `--kx-primary-hover`, the product pill uses `--kiorly-product-accent-text` on the soft ground.
### Added
- Added the widget Preact logo single home: `@kiorly/ui-components/brand/preact` (KiorlyLogo Preact component + model helpers) — moved from provider apps/widget/src/brand/kiorly-logo.
- New CSS variables `--kiorly-product-accent-solid`, `-hover`, `-on`.
- `consumer-check.mjs` verifies a tracked `kiorly-theme.json` override map against the contrast matrix (`scripts/contrast-lib.mjs`, shipped).
- docs/COLOUR-SYSTEM.md.

## 0.4.0 (unreleased)
### Added
- `/charts`: `BarChart`, `LineChart`, `Sparkline`, `Donut`. SVG only, no dependency; each has an accessible name, a data table (visually hidden unless `showTable`), per-series markers plus a legend (never colour alone), RTL-reversed axes, Western digits. Series colours `--kui-chart-1..6` map to existing tokens; their 3:1 contrast against the surface is part of `check-contrast` (light and dark). String key `chart.noData`.
- Visual regression scaffolding (gallery, Playwright config, `visual` and `visual-update-baselines` workflows; baselines pending).

## 0.3.0 (unreleased)
### Added (wave 2b)
- `/strings`: shared English and Arabic default packs, `createTranslate`, `registerStringPack`, `useStrings` (in `/react`), plugin `strings`, provider `lang` and `strings`. Override order in EXTENDING.md section 11.
- `/brand`: `KiorlyLogo` and the logo model (geometry generated from the founder SVGs, accent from the product registry).
- `/react`: `Toaster` (with `toast()` store in the root entry), `DateTimeField` (+ `toInputValue`, `fromInputValue` in `/i18n`), `FileField` (+ pure `validateFiles`, `matchesAccept` in `/headless`).
- `/deploy`: `DeployVersionBanner` and the framework-free deploy watcher.
- `consumer-check.mjs` also fails when a locale file re-declares a shared string key identically.
### Changed
- `SignInShell`, `AppShell`, `Dialog`, `Button` (loading), `StatusPill`, `EmptyState`, `ErrorState`, `LoadingState`: wording props are now optional and default to the shared pack. `SignInShell` `labels` is partial; a known server error code shows the shared wording.

## 0.2.0 (unreleased)
### Added (wave 2)
- `/cards`: the card kit (`Card`, `Stat`, `Bars`, `Dial`, `Progress`, `CardList`, `Chip`, `Switch`, `CardState`, count-up hooks) with `cards.css` generated here (`src/cards/source`) and `paper.css`. Moved from the per-product vendored copies.
- `/shell`: `useRail`, `RailToggle`, `useDensity`, `CommandPalette`, `filterCommands`; `shell.css`.
- `/dashboard`: dashboard engine and `Dashboard` view.
- `/react`: `Dialog`, `Sheet` (native `<dialog>`: focus trap, Escape and focus return from the platform), `SelectField` (native select with field wiring).
- `/patterns`: `SlotPicker` (radio group, RTL-aware arrow keys), `SignInShell` (all words supplied by the product), `AppShell` (skip link, named landmarks, collapsible rail).
- `static/*`: framework-free bundle for Dental, Radiology and the Account site (`kiorly-tokens.css`, `kiorly-cards.css`, `kiorly-paper.css`, `kiorly-shell.css`, `kiorly-ui.css`, `kiorly-cards.js`, `kiorly-shell.js`).
- Contrast gate covers the card-kit palette (46 more pairs).
### Breaking (0.x)
- The card kit's default brand key (the retired brand name) is now `kiorly` (`data-kc-brand="kiorly"`, also the default look). No product sets the old key today, so no consumer is affected.

## 0.1.0
### Added
- Tokens: `@kiorly/ui-components/tokens.css`, `/tokens` (typed theme for React and React Native), `/tailwind-preset`, `/shadcn-bridge.css`. Generated from `tokens/tokens.json` and `tokens/brand-registry.json`; parity with the per-product copies verified byte for byte (comment header aside) on 20 Dec 2026.
- Core: `cx`, direction helpers (`isRtlLanguage`, `directionFor`, `registerRtlLanguage`), `applyTheme`.
- i18n: `toWesternDigits`, `digitsOnly`, `westernLocale`, `installWesternDigits` (no import-time side effect).
- Headless: `Slot` (asChild), `useField` (label, description, error wiring), `useControllableState`.
- Extensions: `createRegistry` and the plugin contract (status tones, variants, defaults, RTL languages).
- React: `Button`, `StatusPill`, `EmptyState`, `ErrorState`, `LoadingState`, `Skeleton`, `TextField`, `PhoneField`, `KiorlyUIProvider`.
- Styles: `styles.css` in `@layer kiorly-ui` (logical properties, dark and light, reduced motion).
- Gates: typecheck, unit, axe matrix (LTR/RTL x light/dark), token contrast, public API snapshot, naming gate, gitleaks, pack smoke, `ci-required`.
- `scripts/consumer-check.mjs`: fails a consumer that still holds a byte-identical copy of a file that now lives here.
