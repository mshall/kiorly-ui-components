# Changelog

Semver. While the version is 0.x a MINOR may contain a breaking change, and every one is listed under "Breaking" with a migration note. From 1.0.0 breaking = MAJOR only. Every release lists the `npm run api:update` diff (added / removed public names).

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
