# Changelog

Semver. While the version is 0.x a MINOR may contain a breaking change, and every one is listed under "Breaking" with a migration note. From 1.0.0 breaking = MAJOR only. Every release lists the `npm run api:update` diff (added / removed public names).

## 0.1.0 (unreleased)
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
