# Audit: UI that exists in more than one place (20 Dec 2026)

Method (read-only, evidence not guesses): every Kiorly frontend root was scanned for files with the same base name in two or more places, hashed (md5 for grouping, sha256 for the consumer gate), and grepped for the behaviours in the request (phone, upload, date/time, toast, dialog, charts, status, states, RTL). Roots: marketplace `web`, `ops`, `mobile`, `widget`; Clinic web; Pharmacy web; Lab web; Passport UI, Account home, Account site; staff app (Expo); business app (Expo); migration web; the shared card kit and brand kit (`_brand`); the marketing motion kit (`_marketing`); Dental and Radiology static staff web and the vertical framework package. About 2,500 source files were scanned; 275 base names occur in two or more places.

"Places" = distinct apps (a repo with several apps counts each app). "Variants" = distinct file contents among the copies (1 = byte-identical everywhere).

Two things the scan corrected from the brief:
- The shared brand CSS variables are `--kx-*` (260 of them, generated from one `tokens.json`), byte-identical in five web apps and the Radiology static web. `--kxm-*` is only the six-variable palette of the marketing motion kit.
- Dental and Radiology have no React source: their staff web is static HTML/JS/CSS shipped through the vertical framework package. That is a third target (framework-free), alongside React DOM and React Native.

## Ranked table

Rank = places x divergence x (cost of the bug it prevents) / effort. Wave 1 is built in 0.1.0; wave 2 is next; wave 3 needs a design decision or a new entry point.

| # | Component / family | Places | Files | Variants | Divergence | Proposed API | Wave |
|---|---|---|---|---|---|---|---|
| 1 | Brand tokens: `tokens.css`, `shadcn-bridge.css`, Tailwind preset, RN `theme.ts` | 5 web apps + Radiology static (+ RN via `theme.ts`) | 10+ | 1 | none (byte-identical); source is one `tokens.json` | `/tokens.css`, `/tokens`, `/tailwind-preset`, `/shadcn-bridge.css` | **1 (built)** |
| 2 | Empty / loading / error states | 5 (`states.tsx`) + used in 9 apps (about 330 files) | 5 | 4 | high: each app re-implements with its own copy and i18n coupling | `EmptyState`, `ErrorState`, `LoadingState`, `Skeleton` (title, description, icon, action slots; roles) | **1 (built)** |
| 3 | Status pills and badges | 6 apps, about 100 files match; no shared component | ~100 | n/a | high: each product maps its own status codes to colours by hand | `StatusPill` + registry `statusTones` | **1 (built)** |
| 4 | Button (and the shadcn primitive layer) | 3 web apps share the shadcn layer: 63 files for 23 primitives | 63 | 49 | medium: Button differs in 3 variants (inline `cva` vs split `button-variants`), `dialog`, `dropdown-menu`, `tabs`, `table` diverge | `Button` (variants, sizes, loading, slots, `asChild`) now; rest in wave 2 | **1 (Button)** / 2 (rest) |
| 5 | Phone input and digits | tel inputs in 5 apps (2/8/2/2/4 files); `western-digits.ts` byte-identical in 6 apps | 24 | 1 (digits) | medium: Clinic has a rich conflict-aware phone field, others a plain input | `PhoneField` (LTR in RTL, keypad, digit normalisation), `toWesternDigits`, `installWesternDigits` | **1 (built)**; the Clinic duplicate-patient check stays a Clinic wrapper over `PhoneField` |
| 6 | Text field (label, hint, error wiring) | every form in 7 apps; hand-wired `aria-describedby` | many | n/a | high: wiring differs per form | `TextField`, headless `useField` | **1 (built)** |
| 7 | Card kit: cards, stat, bars, dial, paper, `ShellKit`, command filter, dashboard engine | 9 places (5 web apps byte-identical, 2 static, 2 RN variants) | 39 | 14 | low on web (single source in the workspace brand kit + vendor script); RN and vanilla are ports | `/cards` (React), `/static` (vanilla CSS + JS), `/native` later | 2 (first, mechanical, highest return) |
| 8 | Dialog / sheet / popover / menu / select | Radix wrappers in 3 apps (3 variants each); hand-rolled `role="dialog"` in Pharmacy (35 files) and Lab (39) | ~100 | 3+ | high; the hand-rolled ones are the accessibility risk (focus trap, escape, return focus) | `Dialog`, `Sheet`, `Popover`, `Menu`, `Select` on optional Radix peer | 2 |
| 9 | Auth screens: unified sign-in, method tabs, default method, product switch link, front door | Clinic, Pharmacy, Lab (identical); front door in Pharmacy and Lab (2 variants, 24 KB); Passport UI and Account have their own | 20 | 9 | low between Clinic/Pharmacy/Lab (identical copies), high to Passport UI | `SignInShell` pattern with slots (headless method state + styled shell) | 2 |
| 10 | App shell: `ShellKit` (rail, density, palette), `shell.css`, org identity bar, language switcher/menu, `AppLayout` / `OpsLayout` | 4 identical (`ShellKit`, `shell.css`); 6 places for language switch; org bar 3 variants | 20 | 6 | medium | `AppShell` pattern with slots; `LanguageSwitcher` headless + styled | 2 |
| 11 | Deploy-version banner + `deploy-version.ts` | 5 apps (Clinic, Pharmacy, Lab, marketplace web, ops) | 13 | 7 (logic byte-identical x4, view differs) | low logic, medium view | headless `useDeployVersion` + `DeployVersionBanner` | 2 |
| 12 | Date/time field and slot picker | `datetime-local` / date / time inputs in 124 files across 6 apps; `SlotPicker` + `SlotButton` in marketplace web (9) and mobile (2) | 135 | n/a | high; booking is the revenue path | `DateTimeField`, headless `useSlotGrid`, `SlotPicker` (RTL, timezone as prop) | 2 |
| 13 | Toast | Sonner wrapper identical in 2 apps; used in 5 apps (about 350 files) | 2 + usages | 1 | low | `Toaster` adapter (optional peer) with the library's tokens and live-region defaults | 2 |
| 14 | File upload | `type="file"` / pickers in 53 files across 6 apps; no shared component | 53 | n/a | high; document handling is PHI-adjacent | `FileDrop` headless (validation hooks, size/type caps, no preview of unknown content) | 2 |
| 15 | Logo | `KiorlyLogo.web.tsx` byte-identical in 6; native variant in 2; `Logo.tsx` in 5 (5 variants); brand lockup in 2 | 15 | 9 | low (web), medium (the per-app `Logo.tsx`) | `Logo` (SVG, product accent) | 2 |
| 16 | Hooks: `useRTL`, `useTheme`, `usePageTitle`, `useCountdown`, `useOnline`, `useMediaQuery`, `useInView` | 2 to 6 places each, identical where shared | 11 | 5 | low | `useDirection` is in 0.1.0 (provider); the rest as headless hooks | 2 |
| 17 | Charts | `charts.tsx` in Pharmacy and Lab (2 variants), bars/dial in the card kit, inline SVG in 8 apps | ~50 | 2+ | medium | accessible `Bars`, `Dial`, `Sparkline` with a table fallback; no chart library dependency | 3 |
| 18 | React Native shared UI: states, `kit`, `ui`, KeyboardForm, LayoutEditor, haptics, motion, paper, CrashScreen, AnimatedSplash, BrandHeader, Icon, LanguageMenu, SignOutSheet | staff app, business app, marketplace mobile (3 apps; 8 files byte-identical) | 43 | 29 | medium | `/native` entry over the same tokens and headless layer | 3 (needs a design pass; tokens are already shared) |
| 19 | Static framework-free kit: `kiorly-ui.css` (39 KB), cards, paper, shell CSS/JS, tokens, tour | Dental, Radiology (cards and paper byte-identical), vertical framework | 12 | 5 | low | `/static` CSS bundle replaces the copy inside the vertical framework | 2 |
| 20 | Marketing motion kit (`beam`, `orb`, `iris`, `light`, `grain`, `molecule`, `geometry`, `runtime`, `marketing.css`, `--kxm-*`) | 3 (kit source, marketplace web, Account site), byte-identical | 30 | 12 | none for scenes | Not a first-wave component library item. Own-written scenes may move to a `/marketing` entry later; anything derived from a licensed template stays in the private premium repository | 3 |
| 21 | Formatting helpers (`format.ts`), `dashboard-engine.ts` | `format.ts` in 8 places with 9 variants; engine in 5 (identical) | 13 | 9 | high for `format.ts` | `/i18n` formatters after a decision on the currency and date policy; engine with the card kit | 2-3 |
| - | API clients, `errors.ts`, `passport.ts`, `oidc.ts`, `hooks.ts` data hooks | 4-6 places each, 4-6 variants | - | - | n/a | Not UI. Belongs to the backend components / SDK lane, flagged to the coordinator | out of scope |

## Reconciliation with the automated duplicate baseline (20 Dec 2026)

An independent line-level scan (10-line window clones, same-name exports, CSS custom properties) over 8 repositories measured 151 UI duplicate families and 18,149 redundant lines (backend 256 families, CI 6, schema 1 are other lanes). It agrees with the ranking above and adds three things; counts only, file detail stays private.

| Finding | Effect on the plan |
|---|---|
| Token CSS is held in 6 repositories and 8 files (not 5 apps): the Account assets, the Account identity-provider dev app and the Clinic docs app carry copies too. 589 distinct token names exist across the copies and 261 names have divergent values somewhere. | Migration adds the Account dev app and the Clinic docs app to the tokens step. Before deleting any copy, `consumer-check` (exact bytes) plus a value diff against the package tokens must show the divergence is stale, not a deliberate product override. |
| The generated logo model and geometry files (`generated`, `model`) are duplicated in 7 repositories, 11 files each (about 1,700 redundant lines): bigger than the web logo component alone. | Logo moves up: first item of wave 2 after the card kit, as `/brand` (geometry model, web and native renderers, product accent). |
| Card-kit CSS is in 6 repositories (about 1,860 lines), paper CSS 6 (580), `Cards` 5 (560), dashboard engine 4 (600), shell kit 5 (280), unified sign-in 4 repositories including the Account login package (360), deploy-version logic and its tests 3 (about 900). | Confirms wave 2 order by redundant lines: card kit (CSS, paper, `Cards`, dashboard engine, shell kit), logo, unified sign-in, deploy-version, then dialogs and pickers. |

Updated wave 2 order (largest measured redundancy first): 1 card kit, 2 logo and brand model, 3 sign-in shell, 4 app shell and deploy-version banner, 5 Dialog / Sheet / Select, 6 slot picker, 7 `/static` bundle. Status in 0.2.0: items 1, 3, 4 (app shell only), 5, 6 and 7 are built; the logo model and the deploy-version banner are next (wave 2b), then toast, date/time field and file upload. The tokens, bridge, Tailwind preset (5 repositories, 666 lines) and digits are already in 0.1.0.

## What wave 1 covers

Rows 1, 2, 3, 5, 6 and the Button of row 4: the tokens (5 identical copies), the state panels (5 divergent copies and about 330 usages), status pills (about 100 hand-mapped files), the phone field with the digit rule (6 identical copies) and the field wiring (every form), plus the Button every app has.

Counts in brief: 21 UI families ranked plus 1 non-UI family routed elsewhere. Byte-identical copies today: tokens and bridge (5 apps), digits (6), web logo (6), card kit web files (5), so those migrations are deletions. Wave 1 = 6 rows (1, 2, 3, 4 Button, 5, 6); wave 2 = 11 rows (7-16, 19) plus part of 21; wave 3 = 3 rows (17, 18, 20).

## Not found

No shared phone/country list, no shared chart library, no shared i18n library beyond `react-i18next` usage, and no component duplicated between Pharmacy and Lab that is not also in Clinic. File-level paths and the full duplicate list are kept in private working notes, not in this public repository.
