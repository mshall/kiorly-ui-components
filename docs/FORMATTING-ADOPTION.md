# Formatting contract adoption (D-Z)

Where each Kiorly product formats numbers and dates today, measured with `scripts/numerals-guard.mjs` on `origin/main` of each product repository on 26 Dec 2026 (MEASURED, `git ls-tree`, tests, generated code, `node_modules`, locale files and the `Docs/` and `tools/` guide folders excluded). Counts only: this file names no defect and no data. Contract: `docs/FORMATTING-CONTRACT.md`.

How to read the columns. **Display calls** = `Intl.NumberFormat`, `Intl.DateTimeFormat` and `toLocale*String` (each is a place that must move to `@kiorly/ui-components/format` or be explained). **Digit runs** = runs of Arabic-Indic or Persian digits in code. Most of these are input normalisers and keyword tables (a parser that accepts `٣` and stores `3`), which the contract allows; they are listed so a reviewer can mark each one `numerals-ok: <reason>` or replace it with `latinDigits`. Direct `Intl` calls are not automatically wrong (several already pass `-u-nu-latn`), but only the shared module is tested for every engine, language and currency.

| Product (repo) | Scanned at | Findings (baseline) | Files | Display calls | `Intl.NumberFormat` | `Intl.DateTimeFormat` | `toLocale*String` | Digit runs | `nu-arab` |
|---|---|---|---|---|---|---|---|---|---|
| Clinic (`kiorly-clinic`) | `3fffe0b6` | 345 | 183 | 249 | 21 | 46 | 182 | 94 | 2 |
| Lab (`kiorly-lab`) | `26b07294` | 48 | 22 | 39 | 13 | 7 | 19 | 9 | 0 |
| Pharmacy (`kiorly-pharmacy`) | `f46a8fe8` | 50 | 22 | 31 | 12 | 8 | 11 | 19 | 0 |
| Radiology (`kiorly-radiology`) | `ab809711` | 31 | 19 | 31 | 6 | 14 | 11 | 0 | 0 |
| Dental (`kiorly-dental`) | `ca409baa` | 29 | 18 | 23 | 5 | 16 | 2 | 6 | 0 |
| Account (`kiorly-account`) | `60ce02f0` | 35 | 15 | 17 | 10 | 1 | 6 | 18 | 0 |
| Business mobile (`kiorly-business-mobile`) | `9cb618e1` | 50 | 11 | 13 | 6 | 5 | 2 | 37 | 0 |
| Marketplace web, ops, mobile, api (`kiorly-marketplace`) | `e9b8bf6a` | 162 | 72 | 102 | 35 | 44 | 23 | 60 | 0 |
| **Total** | | **750** | **362** | **505** | **108** | **141** | **256** | **243** | **2** |
| ui-components (this repo, `src/format` and `src/i18n` excluded) | this PR | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Backend and print paths are included: Clinic API 34 display calls (receipts in `billing-platform/thermal-templates.ts`, reminders in `messaging/appointment-reminder.scheduler.ts`, statements, digests), Radiology API 15, Marketplace API 6, Pharmacy API 6, Lab API 4, Dental API 8. They need the same module (no DOM, no React), not a second server formatter.

## First migration targets (highest clinical and financial risk, small PRs)

Order inside each product: money and doses first, then appointment times, then identifiers and phone numbers, then dashboards. One central helper per product usually covers dozens of call sites, so the first PR replaces the body of that helper with the contract and keeps its signature.

| Product | PR 1 (central helper, keeps its signature) | PR 2 | PR 3 |
|---|---|---|---|
| Clinic | `apps/web/src/lib/money-display.ts` (`formatMoneyAmount`, used by dashboard, HR, revenue) and `formatNumberLocalized` | `apps/api/src/billing-platform/thermal-templates.ts` and `billing/cashier-shift.service.ts` (receipts, shift totals) via `createFormatter(..., { isolate: "embed" })` | `apps/web/src/features/appointments/appointments-time-grid.tsx` and `appointments-calendar-panel.tsx` (slot times) |
| Lab | `apps/web/src/lib/format.ts` | `features/finance/CommandCenterPage.tsx`, `SharedFinance.tsx` (money) | `apps/api/src/common/business-time.ts` (report timestamps) |
| Pharmacy | `apps/web/src/lib/format.ts` (`fmtMoney`, `fmtNum`, `fmtDate`, `fmtDateTime`) | `apps/api/src/common/dates.ts` | `pages/Plan.tsx` and `KiorlyFrontDoor.tsx` (prices) |
| Radiology | `apps/web/public/ris-ui.js` | `apps/api/src/reconciliation.ts` (money) | `packages/vertical-framework/src/scheduling.ts` (appointments) |
| Dental | `apps/dental-api/src/comms.ts` (patient messages with times) | `apps/dental-web/public/js/pay.js` (money) | `public/js/widgets/schedule-card.js` (appointments) |
| Account | `apps/kiorly-site/src/plans.ts` (prices) | `calc.ts` | `guided-ui.ts` |
| Business mobile | `src/lib/format.ts` (already post-normalises digits; becomes a thin wrapper over `/format-native`) | `src/modules/pharmacy/lib.ts` (dispensing quantities and prices) | `src/modules/clinic/helpers.ts` |
| Marketplace | `apps/web/src/lib/format.ts` (16 calls) | `apps/mobile/src/lib/format.ts` and `apps/ops/src/lib/format.ts` (same helpers, three copies: reduce to one wrapper over the contract) | `apps/ops/src/components/dash/Dash.tsx` |

Preconditions for every product PR: a release of `@kiorly/ui-components` that contains `/format` (the entry ships in the release after this change merges), the product's pin bumped in the same PR or an earlier one, the guard added with `--init` (today's counts as the baseline), and `--tighten` run in the PR that removes calls. Clinical wording and units stay the product's. No stored value changes: every replacement is on the render path.

Not done by this contract and left to each product: parsing typed numbers, relative time, countdown and duration strings (`45m`), per-country phone grouping, and the legacy `data-numerals="arab"` switch in `/i18n`. The Clinic web app still ships a user numerals toggle (`apps/web/src/lib/arabic-numerals.ts`, `western-digits.ts`, `main.tsx`) that returns `ar-EG-u-nu-arab`; the contract has no such switch, so retiring or keeping that toggle is part of the D-Z decision, not something this adoption silently removes. The guard flags it (`nu-arab`).
