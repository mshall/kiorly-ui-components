# Formatting contract (D-Z): Latin digits in every language

One contract for how Kiorly shows money, numbers, clinical measurements, doses, dates, times, phone numbers, identifiers, addresses, appointment windows, quantities and operational or financial figures. It is implemented once, in `@kiorly/ui-components/format`, and consumed by every product. Products never format these values themselves.

Status: the shared module and guard are BUILT and FIXTURE_TESTED here. Founder register row D-Z (numeral policy) is Pending Approval; this contract implements its recommendation (Latin digits for all four languages) and keeps every locale-aware rule that does not concern digits. Nothing stored is changed anywhere: this is display only.

## 1. The rule

1. **Latin digits 0-9 in ar, en, fr and es.** Always. For every kind of value. There is no per-language or per-user switch in this module (the legacy `data-numerals="arab"` opt-in of `/i18n` is outside the contract; the guard flags it).
2. **Everything else stays locale-aware**: decimal and thousands separators, currency symbol and where it sits, date order, month names, 12 or 24 hour time, percent spacing.
3. **Gregorian calendar** in clinical and financial records. `ar-SA` would default to Hijri in some engines; the contract forces `-u-ca-gregory`.
4. **Display only.** Functions format; they never parse back into stored values and never change what is saved. Free text typed with Arabic-Indic digits (an address line, a note) is shown with Latin digits via `latinizeText`; the stored text is untouched.
5. **Unknown is never zero.** Missing or invalid input renders the fallback (default an em dash), never `NaN`, never `0`, never an empty cell that reads as zero.
6. **Engine independent.** Every result is normalised after `Intl`, so an engine that ignores `-u-nu-latn` (older Hermes, some Android ICU builds) still returns Latin digits and `.`, `,`, `%`.

## 2. Locale resolution

`resolveFormatLocale(input)` is the only place that builds the Intl tag: `<language>[-<region>]-u-ca-gregory-nu-latn`. A numbering system or calendar in the input is ignored on purpose.

| Input | Resolved |
|---|---|
| `ar` | `ar-EG-u-ca-gregory-nu-latn` |
| `en` | `en-GB-u-ca-gregory-nu-latn` (24-hour, day first, as the products already do) |
| `fr` | `fr-FR-u-ca-gregory-nu-latn` |
| `es` | `es-ES-u-ca-gregory-nu-latn` |
| `ar-SA`, `en-US`, `fr-CA`, `es-MX` | region kept |
| `ar-EG-u-nu-arab`, `ar-SA-u-ca-islamic` | extension dropped, Latin and Gregorian |
| invalid or empty | `en-GB-u-ca-gregory-nu-latn` (never throws) |

## 3. Decision tables (MEASURED on Node 24 ICU, pinned by `test/format.test.ts`)

`<N>` = NBSP U+00A0, `<NN>` = narrow NBSP U+202F, `<R>` = RLM U+200F, `<L>` = LRM U+200E (kept from CLDR on purpose, see section 5).

### Numbers (`formatNumber(1234567.891)`, 4-digit `1234.5`, `formatPercent(0.925)`)

| Lang | Decimal | Grouping | 4-digit number | Percent |
|---|---|---|---|---|
| ar | `.` | `,` | `1,234.5` | `92.5<L>%<L>` |
| en | `.` | `,` | `1,234.5` | `92.5%` |
| fr | `,` | `<NN>` | `1<NN>234,5` | `92,5<N>%` |
| es | `,` | `.` | `1234,5` (locale rule: no grouping below 5 digits; `grouping: "always"` gives `1.234,5`) | `92,5<N>%` |

Arabic with Latin digits uses `.` and `,` (the CLDR `latn` symbols for `ar-EG`). The Arabic decimal and thousands signs (U+066B, U+066C) and the Arabic percent sign (U+066A) are normalised to `.` `,` `%` so a value never mixes scripts.

### Money (`-1234567.5`, EGP, AED, USD, EUR; `display: "code"` shown for exactness)

| Lang | Pattern | Example (`display: "code"`) | Symbol display (EGP / EUR) |
|---|---|---|---|
| ar | number, `<N>`, symbol | `<R>1,234.50<N>EGP` | `<R>1,234.50<N>ج.م.<R>` / `<R>1,234.50<N>€` |
| en | symbol or code, `<N>`, number | `EGP<N>1,234.50` | `EGP<N>1,234.50` / `€1,234.50` |
| fr | number, `<N>`, symbol | `1<NN>234,50<N>EGP` | `1<NN>234,50<N>EGP` / `1<NN>234,50<N>€` |
| es | number, `<N>`, symbol | `1234,50<N>EGP` | `1234,50<N>EGP` / `1234,50<N>€` |

Minor units: `formatMoneyMinor(123450, "EGP", lang)` is exact (the point is placed in the digit string; no float division, bigint safe) and uses the currency's own exponent (EGP, AED, USD, EUR 2; JPY 0; KWD 3). Dashboards may pass `fractionDigits: "whole"`.

### Clinical values (value and unit are one group, unit text is the caller's)

| Lang | `92 mg/dL` | `1.5 mmol/L` | `37.5 °C` | dose `0.5 mg` | range `5-10 mg` |
|---|---|---|---|---|---|
| ar | `92<N>mg/dL` | `1.5<N>mmol/L` | `37.5°C` | `0.5<N>mg` | `5–10<N>mg` |
| en | same | `1.5<N>mmol/L` | `37.5°C` | `0.5<N>mg` | `5–10<N>mg` |
| fr | same | `1,5<N>mmol/L` | `37,5°C` | `0,5<N>mg` | `5–10<N>mg` |
| es | same | `1,5<N>mmol/L` | `37,5°C` | `0,5<N>mg` | `5–10<N>mg` |

No thousands separator on a clinical value unless a caller asks (`1500 mg`, never `1,500` that could be read as 1.5 in fr or es). Units are never translated, re-cased or reordered. Up to 3 decimals, trailing zeros trimmed unless `minFractionDigits` is set. A range needs both ends or it renders the fallback; a negative end switches to a spaced dash (`-5 – 5 mmHg`).

### Dates and times (5 Dec 2026, 17:05 Cairo)

| Lang | Date (numeric, 4-digit year) | Time | Date and time | Long date |
|---|---|---|---|---|
| ar | `05<R>/12<R>/2026` | `5:05 م` (12-hour, locale) | `05<R>/12<R>/2026، 5:05 م` | `5 ديسمبر 2026` |
| en (en-GB) | `05/12/2026` | `17:05` | `05/12/2026, 17:05` | `5 December 2026` |
| fr | `05/12/2026` | `17:05` | `05/12/2026 17:05` | `5 décembre 2026` |
| es | `05/12/2026` | `17:05` | `05/12/2026, 17:05` | `5 de diciembre de 2026` |
| en-US | `12/05/2026` | `5:05 PM` | `12/05/2026, 5:05 PM` | `December 5, 2026` |

24-hour clocks show two hour digits (`08:30`); 12-hour clocks do not pad. `hourCycle` is set explicitly (never `24:05`). The short year is never used (es `05/12/26` would be ambiguous in a record).

**Time zones.** Pass the clinic zone (`timeZone: "Africa/Cairo"`) for clinical and financial documents. A date-only string (`2026-12-05`) and a clock-only string (`09:30`) are floating values and never shift with any zone. Invalid dates (`2026-02-31`) render the fallback; they are not rolled over.

**Appointments.** `formatAppointmentWindow(start, end)` prints the date once and the time range for a same-day slot (`05/12/2026, 15:00–15:30`), and both full date-times when the slot crosses midnight in the zone (`05/12/2026, 23:00 – 06/12/2026, 01:30`). The date-time separator comes from Intl (`, `, a space in fr, `،` in ar).

### Phone numbers, identifiers, addresses

| Function | Does | Example |
|---|---|---|
| `formatPhone` | Latin digits, keeps `+` and the user's separators, removes bidi marks, trims | `+٢٠ ١٠٠ ١٢٣` gives `+20 100 123` |
| `normalizePhone` | `+` and digits only, `00` read as `+` (for `tel:` links and comparison) | `00٢٠ 100-123` gives `+20100123` |
| `formatIdentifier` | Latin digits, bidi marks removed (MRN, order, accession, lot, national id, postal code) | `MRN-٠١٢٣` gives `MRN-0123` |
| `latinizeText` | digits only, everything else untouched (address lines, notes) | `١٢ شارع التحرير` gives `12 شارع التحرير` |

Per-country phone grouping is the caller's choice (a phone library); the contract only guarantees digits and direction.

## 4. API (one entry, no DOM, no React)

```ts
import { formatMoney, formatMoneyMinor, formatMeasurement, formatDose, formatRange, formatDate, formatTime,
         formatDateTime, formatAppointmentWindow, formatPhone, formatIdentifier, bidiDirFor, createFormatter } from "@kiorly/ui-components/format";

formatMoneyMinor(123450, "EGP", lang);                    // exact
formatMeasurement(92, "mg/dL", lang);                      // "92 mg/dL"
formatDate(iso, lang, { timeZone: "Africa/Cairo" });
const f = createFormatter(lang, { timeZone: "Africa/Cairo", isolate: true }); // plain-text adapter
```

`createFormatter(lang, { isolate })` binds one language and, for plain-text channels, wraps every value in bidi isolates (`isolate: true`) or embeddings (`"embed"`). The fallback is never wrapped.

## 5. RTL and bidi rules

The module leaves CLDR's own directional marks in place (they position the Arabic currency symbol and the day-month-year separators correctly) and adds isolation only where asked.

| Value | Direction inside a sentence | Why |
|---|---|---|
| measurement, dose, range, number, percent, quantity, phone, identifier | **ltr as one group** (`bidiDirFor` returns `ltr`) | `92 mg/dL` must never become `mg/dL 92` (W282); phone numbers and ids read left to right in Arabic text |
| money, date, time, date-time, address, text | **auto** | the Arabic currency symbol and month names flow right to left around Latin digits as CLDR intends; forcing LTR would put the symbol on the wrong side |

HTML: `<bdi dir={bidiDirFor("measurement")}>{formatMeasurement(92, "mg/dL", lang)}</bdi>`. Tables: numeric columns use `dir="ltr"` on the cell content (or `<bdi>`), `text-align: end` for amounts so decimals line up in both directions, and `font-variant-numeric: tabular-nums` where the font supports it. Ranges keep the en dash with no spaces; ranges with a negative end use spaced dashes. Percent: Latin `%` always. Negative numbers: the engine's minus (with an LRM in ar) is kept, never replaced by a parenthesis.

Plain text (receipts, PDF, SMS, push, e-mail text): `createFormatter(lang, { isolate: true })`, or `isolate(text, bidiDirFor(kind))`. Thermal printers and old Android text stacks: `isolate: "embed"` (LRE/RLE + PDF). Data export (CSV, search keys, comparisons): `stripBidiMarks`.

## 6. Platform adapters

| Platform | Entry | Notes |
|---|---|---|
| Web (React, Vite, Next) | `@kiorly/ui-components/format` | pure functions; `bidiDirFor` for `<bdi dir>` |
| React Native (Business mobile) | `@kiorly/ui-components/format-native` | `createNativeFormatter(lang)` uses embeddings; `nativeValueStyle(kind)` gives `{ writingDirection }`; `probeIntl()` reports once at start-up whether Hermes honours `nu-latn` natively (the contract holds either way) |
| Server, PDF, receipts, messages | the same `/format` entry | no DOM or React import, so it runs in Node. `createFormatter(lang, { timeZone, isolate: true })` is the receipt adapter. A backend-components wrapper is not needed: it would only re-export this module, and a second copy would break the shared-components rule |

## 7. Guard

`scripts/numerals-guard.mjs` (bin `kiorly-ui-numerals-guard`) scans non-test source for: `Intl.NumberFormat`, `Intl.DateTimeFormat`, `.toLocaleString(`, `.toLocaleDateString(`, `.toLocaleTimeString(`, Arabic-Indic or Persian digit literals, and `nu-arab` / `data-numerals="arab"`. It uses a shrink-only per-file baseline: a file may never exceed its baseline, a new file starts at 0, `--tighten` only lowers, `--init` refuses to overwrite. A reviewed exception needs `numerals-ok: <reason>` on the line or the line above and is counted in the report.

```bash
npx kiorly-ui-numerals-guard --root . --baseline numerals-baseline.json --init     # once, today's counts
npx kiorly-ui-numerals-guard --root . --baseline numerals-baseline.json            # in CI: fails on growth
npx kiorly-ui-numerals-guard --root . --baseline numerals-baseline.json --tighten  # after a migration PR
```

This repository runs it as `npm run numerals` (baseline 0, enforced by `test/numerals-guard.test.ts` inside the existing unit job: no new CI job). Per-product baselines and adoption counts: `docs/FORMATTING-ADOPTION.md`.

## 8. What is not in the contract

Locale-aware parsing of typed numbers, relative time ("5 minutes ago"), durations and countdowns (`45m`, products own their unit words), list and plural formatting, and per-country phone and address layouts. They can be added behind the same entry without changing the rules above.

## 9. Migration

Replace, in this order of clinical and financial risk: money and doses, measurements and results, appointment times, identifiers and phone numbers, dashboards. Each replacement is a display change only. Run the guard with `--tighten` in the same PR so the baseline drops. Products that still call `installWesternDigits()` keep it until their last direct `Intl` call is gone; the new formatters do not depend on it.
