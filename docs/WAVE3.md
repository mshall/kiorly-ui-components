# Wave 3 design: charts wrapper and React Native

## A. Charts (built in 0.4.0: BarChart, LineChart, Sparkline, Donut; Pharmacy and Lab `charts.tsx` migration pending the hold)
Audit rows 17: `charts.tsx` in Pharmacy and Lab (two variants), bars and dial in the card kit, inline SVG in 8 apps (about 50 redundant lines each place).
- Entry `/charts`: `Sparkline`, `BarChart`, `LineChart`, `Donut`, built on the existing card-kit `Bars` and `Dial` maths, SVG only, no chart library dependency.
- Contract: data in, accessible output out. Every chart renders an `<svg role="img">` with a title and a visually-hidden table of the same data (WCAG 1.1.1, 1.4.1); colour is never the only encoding (patterns or direct labels); series colours come only from `--kx-chart-*` tokens (to add, contrast-checked in `check-contrast`).
- RTL: the x axis reverses in RTL; numbers stay Western digits (`/i18n`); axis labels are caller-formatted strings (the product owns currency and date format).
- Extension: `renderTooltip` and `formatValue` slots; no built-in domain words (strings pack only for generic ones like "No data").
- Consumers (from the audit): Pharmacy, Lab, Clinic dashboards, marketplace ops, Passport UI. Dental and Radiology get the same output through `/static` (a small vanilla `kiorly-charts.js`).
- Acceptance: axe clean, visual baselines, tarball size budget (chart entry under 6 KB gzip), no new dependency.

## B. React Native (`/native`)
Audit row 18: staff app, business app and marketplace mobile share 8 byte-identical files (states, kit, ui, KeyboardForm, LayoutEditor, haptics, motion, paper, CrashScreen, AnimatedSplash, BrandHeader, Icon, LanguageMenu, SignOutSheet); tokens already come from the generated `theme.ts`.
- Entry `/native` with `react-native` as an optional peer dependency; no DOM imports. Same layers: headless logic (`useField`, `useControllableState`, string packs, `filterCommands`, deploy-free) is reused as-is; only the rendering differs.
- Order: (1) states and `Skeleton`, (2) `Button`, `StatusPill`, `TextField`, (3) `KeyboardForm`, sheets (RN `Modal`), (4) the native logo (`KiorlyLogo.native.tsx` already exists in the brand source), (5) BrandHeader, LanguageMenu, SignOutSheet, (6) motion and haptics wrappers behind a `reducedMotion` switch.
- Rules: logical layout (`start`/`end`, no left/right), `I18nManager` driven direction, minimum 44 pt targets, `accessibilityRole` and `accessibilityState` on every control, dynamic type respected, no copy except string packs.
- Tests: jest with `react-native` preset for logic and render smoke; accessibility checked with testing-library queries by role and label (no axe on native); device screenshots stay out of free CI.
- Distribution: same tarball; Metro resolves `/native` through the exports map (needs `unstable_enablePackageExports` or a `react-native` condition: verify in each app before adoption; fallback is a `react-native` field entry).
- Consumers: staff app, business app, marketplace mobile (read-only audit; no PR until the separation hold lifts).

## Order and gates
Charts first (more consumers, web only, low risk), then native in the order above. Each step is its own PR with docs, tests, API snapshot update and mailbox FYI.
