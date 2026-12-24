/**
 * D-Z shared formatting contract: money, numbers, clinical measurements, doses, dates, times, phone numbers, identifiers and quantities.
 *
 * Rules (docs/FORMATTING-CONTRACT.md):
 *  1. Latin digits 0-9 in ar, en, fr and es, in every engine (the output is normalised even when an engine ignores `-u-nu-latn`).
 *  2. Everything else stays locale-aware: decimal and grouping separators, currency symbol and placement, date order, 12 or 24 hour time, month names.
 *  3. Display only. Nothing here parses or rewrites stored data; invalid or missing input renders `fallback` (default an em dash), never `NaN` and never `0`.
 *  4. Pure functions, no DOM, no React, no globals, no import-time side effects. Safe on servers, in PDF and receipt code, in browsers and in React Native.
 */
import { resolveFormatLocale } from "./locale";
import { isolate as isolateText, latinDigits, latinNumerals, stripBidiMarks, type BidiDir, type IsolateMode } from "./text";

export const DEFAULT_FALLBACK = "\u2014";
const NBSP = "\u00A0";
const EN_DASH = "\u2013";

export type DecimalInput = number | bigint | string | null | undefined;
export type DateInput = Date | string | number | null | undefined;

interface Base {
  /** Text for missing or invalid input. Default an em dash. Never `NaN`, never a silent `0`. */
  fallback?: string;
}

/* ------------------------------------------------------------------ Intl cache */

const nfCache = new Map<string, Intl.NumberFormat>();
const dfCache = new Map<string, Intl.DateTimeFormat>();

function nf(locale: string, o: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(o)}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { ...o, numberingSystem: "latn" });
    if (nfCache.size > 200) nfCache.clear();
    nfCache.set(key, f);
  }
  return f;
}

function df(locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(o)}`;
  let f = dfCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { ...o, numberingSystem: "latn", calendar: "gregory" });
    if (dfCache.size > 200) dfCache.clear();
    dfCache.set(key, f);
  }
  return f;
}

/* ------------------------------------------------------------------ input parsing */

/** A finite number or an exact decimal string; `null` when missing or invalid. Arabic-Indic input digits are accepted. */
function toDecimal(v: DecimalInput): number | string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "bigint") return v.toString();
  const s = latinDigits(String(v)).trim().replace(/\u066B/g, ".");
  return /^[+-]?\d+(\.\d+)?$/.test(s) ? s.replace(/^\+/, "") : null;
}

interface ParsedDate {
  date: Date;
  /** `YYYY-MM-DD` or `HH:mm` input has no instant: it is formatted in UTC so no timezone can shift the calendar day or the clock time. */
  floating: boolean;
}

function toDate(v: DateInput): ParsedDate | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : { date: v, floating: false };
  if (typeof v === "number") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : { date: d, floating: false };
  }
  const s = latinDigits(String(v)).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const date = new Date(Date.UTC(y, mo - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? { date, floating: true } : null;
  }
  m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (m) {
    const [h, mi] = [Number(m[1]), Number(m[2])];
    return h > 23 || mi > 59 ? null : { date: new Date(Date.UTC(1970, 0, 1, h, mi)), floating: true };
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : { date: d, floating: false };
}

const fb = (o?: Base) => o?.fallback ?? DEFAULT_FALLBACK;
const out = (s: string) => latinNumerals(s);

/* ------------------------------------------------------------------ numbers */

export interface NumberOptions extends Base {
  minFractionDigits?: number;
  maxFractionDigits?: number;
  /**
   * Thousands grouping. Default `"auto"` (the locale's own rule: es leaves 4-digit numbers ungrouped, `1234,5`) for numbers, money and quantities, and `false` for
   * measurements and doses. `"always"` (or `true`) groups every number of 4 or more digits in every locale (`1.234,5`), which keeps table columns aligned.
   */
  grouping?: boolean | "auto" | "always";
  /** `compact` is locale-aware: Arabic uses Arabic words (for example "ألف") with Latin digits. Use for dashboards only, never for money or clinical values. */
  compact?: boolean;
  signDisplay?: "auto" | "always" | "exceptZero" | "never";
}

/** Intl's `useGrouping`: `true` and `"always"` group always, `"auto"` is the locale rule. Typed loosely because older lib typings only know booleans. */
function groupingOpt(g: boolean | "auto" | "always" | undefined): { useGrouping?: boolean } {
  if (g === undefined || g === "auto") return {};
  return { useGrouping: (g === true || g === "always" ? "always" : false) as unknown as boolean };
}

function numberOpts(o: NumberOptions, defaults: { max: number; grouping: boolean | "auto" }): Intl.NumberFormatOptions {
  const max = Math.max(0, Math.min(20, o.maxFractionDigits ?? Math.max(defaults.max, o.minFractionDigits ?? 0)));
  const min = Math.max(0, Math.min(max, o.minFractionDigits ?? 0));
  return {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
    ...groupingOpt(o.grouping ?? defaults.grouping),
    ...(o.compact ? { notation: "compact" as const } : {}),
    ...(o.signDisplay ? { signDisplay: o.signDisplay } : {}),
  };
}

/** A plain number: `1,234.5` (en, ar), `1 234,5` (fr), `1.234,5` (es). */
export function formatNumber(value: DecimalInput, lang: string, o: NumberOptions = {}): string {
  const v = toDecimal(value);
  if (v === null) return fb(o);
  return out(nf(resolveFormatLocale(lang), numberOpts(o, { max: 3, grouping: "auto" })).format(v as number));
}

/** A whole count (visits, items, queue length). Rounds, never shows decimals. */
export function formatInteger(value: DecimalInput, lang: string, o: Omit<NumberOptions, "minFractionDigits" | "maxFractionDigits"> = {}): string {
  return formatNumber(value, lang, { ...o, minFractionDigits: 0, maxFractionDigits: 0 });
}

/** A stock or order quantity with optional unit text, for example `1,200 tablets` (unit wording is the caller's). Grouped, up to 3 decimals, trailing zeros trimmed. */
export function formatQuantity(value: DecimalInput, lang: string, o: NumberOptions & { unit?: string } = {}): string {
  const n = formatNumber(value, lang, o);
  return n === fb(o) || !o.unit ? n : `${n}${NBSP}${latinDigits(o.unit)}`;
}

export interface PercentOptions extends Base {
  /** `ratio` (default): 0.925 is 92.5%. `percent`: 92.5 is 92.5%. */
  of?: "ratio" | "percent";
  maxFractionDigits?: number;
  minFractionDigits?: number;
}

/** A percentage with the locale's spacing (`92.5%`, fr `92,5 %`). The sign is always the Latin `%`. */
export function formatPercent(value: DecimalInput, lang: string, o: PercentOptions = {}): string {
  const v = toDecimal(value);
  if (v === null) return fb(o);
  const ratio = (o.of ?? "ratio") === "percent" ? Number(v) / 100 : Number(v);
  const max = o.maxFractionDigits ?? 1;
  return out(nf(resolveFormatLocale(lang), { style: "percent", minimumFractionDigits: o.minFractionDigits ?? 0, maximumFractionDigits: Math.max(max, o.minFractionDigits ?? 0) }).format(ratio));
}

/* ------------------------------------------------------------------ money */

export interface MoneyOptions extends Base {
  /** Default `symbol` (locale decides: `EGP 1,234.50`, `1,234.50 ج.م.`, `1 234,50 EGP`). `code` forces `EGP` everywhere, for ledgers and exports. */
  display?: "symbol" | "narrowSymbol" | "code" | "name";
  /** `"currency"` (default): the currency's own minor units (2 for EGP, AED, USD, EUR). `"whole"`: 0 decimals for dashboards. Or an exact number. */
  fractionDigits?: "currency" | "whole" | number;
  signDisplay?: "auto" | "always" | "exceptZero" | "never" | "negative";
  /** `"always"` groups 4-digit amounts in every locale (aligned money columns, ledgers). Default `"auto"` follows the locale (es: `1234,50`). */
  grouping?: boolean | "auto" | "always";
}

const CURRENCY = /^[A-Za-z]{3}$/;

function moneyFormatter(lang: string, currency: string, o: MoneyOptions): Intl.NumberFormat | null {
  if (!CURRENCY.test(currency)) return null;
  const fd = o.fractionDigits ?? "currency";
  const digits = fd === "currency" ? {} : fd === "whole" ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: fd, maximumFractionDigits: fd };
  return nf(resolveFormatLocale(lang), {
    style: "currency",
    currency: currency.toUpperCase(),
    currencyDisplay: o.display ?? "symbol",
    ...digits,
    ...groupingOpt(o.grouping),
    ...(o.signDisplay ? { signDisplay: o.signDisplay } : {}),
  });
}

/** Money from a MAJOR-unit amount (`1234.5` EGP). Prefer `formatMoneyMinor` for stored integer amounts. An invalid currency code renders the number then the raw code. */
export function formatMoney(amount: DecimalInput, currency: string, lang: string, o: MoneyOptions = {}): string {
  const v = toDecimal(amount);
  if (v === null) return fb(o);
  const f = moneyFormatter(lang, currency, o);
  return f ? out(f.format(v as number)) : `${formatNumber(v, lang, { minFractionDigits: 2, maxFractionDigits: 2 })}${NBSP}${latinDigits(String(currency))}`;
}

/** Number of minor-unit digits for an ISO 4217 code (EGP 2, JPY 0, KWD 3). Unknown codes give 2. */
export function currencyMinorDigits(currency: string): number {
  if (!CURRENCY.test(currency)) return 2;
  try {
    return nf("en", { style: "currency", currency: currency.toUpperCase() }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Money from a stored MINOR-unit integer (`123450` EGP is 1,234.50). Exact: the decimal point is placed in the digit string, no float division. */
export function formatMoneyMinor(minor: number | bigint | string | null | undefined, currency: string, lang: string, o: MoneyOptions = {}): string {
  if (minor === null || minor === undefined) return fb(o);
  const s = latinDigits(typeof minor === "number" ? (Number.isSafeInteger(minor) ? String(minor) : "x") : String(minor)).trim();
  if (!/^[+-]?\d+$/.test(s)) return fb(o);
  const neg = s.startsWith("-");
  const digitsOnly = s.replace(/^[+-]/, "").replace(/^0+(?=\d)/, "");
  const d = currencyMinorDigits(currency);
  const padded = digitsOnly.padStart(d + 1, "0");
  const major = d === 0 ? padded : `${padded.slice(0, -d)}.${padded.slice(-d)}`;
  return formatMoney(`${neg && /[1-9]/.test(digitsOnly) ? "-" : ""}${major}`, currency, lang, o);
}

/* ------------------------------------------------------------------ clinical values */

export interface MeasurementOptions extends Base {
  minFractionDigits?: number;
  maxFractionDigits?: number;
  /** Default false: a clinical value never gets a thousands separator that could be misread as a decimal (`1,5`). */
  grouping?: boolean | "auto" | "always";
}

/** Units that attach to the value with no space. */
const TIGHT_UNITS = new Set(["%", "\u00B0", "\u00B0C", "\u00B0F"]);

function withUnit(num: string, unit: string | undefined): string {
  if (!unit) return num;
  const u = latinDigits(unit).trim();
  return u === "" ? num : TIGHT_UNITS.has(u) ? `${num}${u}` : `${num}${NBSP}${u}`;
}

/**
 * A clinical measurement: value and unit as ONE group, for example `92 mg/dL`, `37.5°C`, `1,5 mmol/L` (fr). The unit text is the caller's and is never translated or
 * re-cased. The value keeps the significant decimals it was given up to `maxFractionDigits` (default 3). Render inside `dir="ltr"` (see `bidiDirFor("measurement")`).
 */
export function formatMeasurement(value: DecimalInput, unit: string | undefined, lang: string, o: MeasurementOptions = {}): string {
  const v = toDecimal(value);
  if (v === null) return fb(o);
  return withUnit(formatNumber(v, lang, { minFractionDigits: o.minFractionDigits, maxFractionDigits: o.maxFractionDigits ?? 3, grouping: o.grouping ?? false }), unit);
}

/** A medication dose, for example `500 mg`, `0.5 mg`, `2.5 mL`. Same rules as `formatMeasurement`; never rounds beyond 3 decimals unless asked. */
export function formatDose(amount: DecimalInput, unit: string | undefined, lang: string, o: MeasurementOptions = {}): string {
  return formatMeasurement(amount, unit, lang, o);
}

/** A range such as `5–10 mg` or `-5 – 5`. Both ends must be valid or the fallback is returned (a half-range would be misread). */
export function formatRange(from: DecimalInput, to: DecimalInput, unit: string | undefined, lang: string, o: MeasurementOptions = {}): string {
  const a = toDecimal(from);
  const b = toDecimal(to);
  if (a === null || b === null) return fb(o);
  const f = (x: number | string) => formatNumber(x, lang, { minFractionDigits: o.minFractionDigits, maxFractionDigits: o.maxFractionDigits ?? 3, grouping: o.grouping ?? false });
  const [x, y] = [f(a), f(b)];
  const sep = x.startsWith("-") || y.startsWith("-") || /[-\u2212]/.test(x + y) ? ` ${EN_DASH} ` : EN_DASH;
  return withUnit(`${x}${sep}${y}`, unit);
}

/* ------------------------------------------------------------------ dates and times */

export type DateStyle = "numeric" | "medium" | "long" | "full";

export interface DateTimeOptions extends Base {
  /** IANA zone, for example `Africa/Cairo`. Clinical and financial documents SHOULD pass the clinic zone; default is the runtime zone. Floating inputs (`2026-12-25`, `15:05`) ignore it. */
  timeZone?: string;
  /** `numeric` (default): day, month and 4-digit year in the locale's order and separators. `medium`/`long`/`full` add month names (Gregorian, in the language). */
  style?: DateStyle;
  /** Force 12 or 24 hour. Default: the locale's own (ar-EG 12 hour, en-GB 24, fr 24, es 24). */
  hour12?: boolean;
  /** Show seconds in times. */
  seconds?: boolean;
}

function dateParts(style: DateStyle): Intl.DateTimeFormatOptions {
  switch (style) {
    case "numeric":
      return { day: "2-digit", month: "2-digit", year: "numeric" };
    case "medium":
      return { day: "numeric", month: "short", year: "numeric" };
    case "long":
      return { day: "numeric", month: "long", year: "numeric" };
    case "full":
      return { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  }
}

function uses12Hour(locale: string): boolean {
  try {
    const hc = df(locale, { hour: "numeric", timeZone: "UTC" }).resolvedOptions().hourCycle;
    return hc === "h11" || hc === "h12";
  } catch {
    return false;
  }
}

/** 24-hour clocks always show two hour digits (`09:30`), 12-hour clocks do not pad (`9:30 ص`). `hourCycle` is set explicitly: `hour12: false` can print `24:05` in some engines. */
function timeParts(lang: string, o: DateTimeOptions): Intl.DateTimeFormatOptions {
  const twelve = o.hour12 ?? uses12Hour(resolveFormatLocale(lang));
  return { hour: twelve ? "numeric" : "2-digit", minute: "2-digit", ...(o.seconds ? { second: "2-digit" as const } : {}), hourCycle: twelve ? "h12" : "h23" };
}

function run(lang: string, v: DateInput, o: DateTimeOptions, parts: Intl.DateTimeFormatOptions): string {
  const p = toDate(v);
  if (!p) return fb(o);
  const tz = p.floating ? "UTC" : o.timeZone;
  try {
    return out(df(resolveFormatLocale(lang), { ...parts, ...(tz ? { timeZone: tz } : {}) }).format(p.date));
  } catch {
    return fb(o);
  }
}

/** A calendar date: `25/12/2026` (en-GB, fr, es-ES order), ar-EG `25/12/2026`; with `style` month names. `YYYY-MM-DD` input is a calendar day and never shifts with the timezone. */
export function formatDate(value: DateInput, lang: string, o: DateTimeOptions = {}): string {
  return run(lang, value, o, dateParts(o.style ?? "numeric"));
}

/** A clock time in the locale's cycle: `15:05` (en-GB, fr, es), `3:05 م` (ar-EG). `HH:mm` input is a floating time. */
export function formatTime(value: DateInput, lang: string, o: DateTimeOptions = {}): string {
  return run(lang, value, o, timeParts(lang, o));
}

/** Date and time together, one locale-ordered string. */
export function formatDateTime(value: DateInput, lang: string, o: DateTimeOptions = {}): string {
  return run(lang, value, o, { ...dateParts(o.style ?? "numeric"), ...timeParts(lang, o) });
}

const joinerCache = new Map<string, string>();

/** The literal the locale puts between a date and a time (`, ` en-GB, ` ` fr, `، ` ar), read from Intl itself so an appointment line matches `formatDateTime`. */
function dateTimeJoiner(lang: string): string {
  const locale = resolveFormatLocale(lang);
  const hit = joinerCache.get(locale);
  if (hit !== undefined) return hit;
  let joiner = ", ";
  try {
    const parts = df(locale, { ...dateParts("numeric"), hour: "numeric", minute: "2-digit", timeZone: "UTC" }).formatToParts(new Date(Date.UTC(2026, 11, 25, 15, 5)));
    const h = parts.findIndex((p) => p.type === "hour");
    const prev = parts[h - 1];
    if (h > 0 && prev && prev.type === "literal" && parts.slice(0, h).some((p) => p.type === "year")) joiner = prev.value;
  } catch {
    /* keep default */
  }
  joinerCache.set(locale, joiner);
  return joiner;
}

/** `15:05–15:35` for a slot. Both ends must be valid. The zone applies to both. */
export function formatTimeRange(start: DateInput, end: DateInput, lang: string, o: DateTimeOptions = {}): string {
  const a = formatTime(start, lang, { ...o, fallback: "" });
  const b = formatTime(end, lang, { ...o, fallback: "" });
  return a && b ? `${a}${EN_DASH}${b}` : fb(o);
}

/**
 * An appointment window: the date once, then the time range (`25/12/2026, 15:05–15:35`). If the end falls on another day in the zone both full date-times are shown,
 * so an overnight booking is never misread.
 */
export function formatAppointmentWindow(start: DateInput, end: DateInput, lang: string, o: DateTimeOptions = {}): string {
  const s = toDate(start);
  const e = toDate(end);
  if (!s || !e) return fb(o);
  const sameDay = formatDate(s.date, lang, { ...o, style: "numeric", fallback: "" }) === formatDate(e.date, lang, { ...o, style: "numeric", fallback: "" });
  if (!sameDay) return `${formatDateTime(s.date, lang, o)} ${EN_DASH} ${formatDateTime(e.date, lang, o)}`;
  return `${formatDate(s.date, lang, o)}${dateTimeJoiner(lang)}${formatTimeRange(s.date, e.date, lang, o)}`;
}

/* ------------------------------------------------------------------ phone numbers and identifiers */

/** Latin digits, `+` and the user's separators kept, bidi marks removed. `+٢٠ ١٠٠ ١٢٣` becomes `+20 100 123`. Grouping rules per country are the caller's choice. */
export function formatPhone(raw: string | null | undefined, o: Base = {}): string {
  if (raw === null || raw === undefined) return fb(o);
  const s = stripBidiMarks(latinDigits(String(raw))).replace(/\s+/g, " ").trim();
  return s === "" ? fb(o) : s;
}

/** Machine form of a phone number: `+` and digits only, `00` prefix read as `+`. For links (`tel:`), comparison and storage requests. Empty string when there are no digits. */
export function normalizePhone(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const s = stripBidiMarks(latinDigits(String(raw))).trim();
  const digits = s.replace(/\D+/g, "");
  if (digits === "") return "";
  return s.startsWith("+") ? `+${digits}` : digits.startsWith("00") ? `+${digits.slice(2)}` : digits;
}

/** An identifier shown to people (MRN, order, accession, lot, barcode, national id, postal code): Latin digits, no bidi marks, trimmed. Letters and punctuation are untouched. */
export function formatIdentifier(raw: string | number | null | undefined, o: Base = {}): string {
  if (raw === null || raw === undefined) return fb(o);
  const s = stripBidiMarks(latinDigits(String(raw))).trim();
  return s === "" ? fb(o) : s;
}

/* ------------------------------------------------------------------ bidi guidance */

export type ValueKind = "money" | "number" | "percent" | "measurement" | "dose" | "range" | "quantity" | "date" | "time" | "datetime" | "phone" | "identifier" | "address" | "text";

const LTR_KINDS = new Set<ValueKind>(["number", "percent", "measurement", "dose", "range", "quantity", "phone", "identifier"]);

/**
 * The direction a value should keep inside a sentence of another direction. Clinical values, phone numbers and identifiers are `ltr` as a group (so `92 mg/dL`
 * never becomes `mg/dL 92`). Money, dates and times are `auto`: Arabic currency symbols and Arabic month names flow right to left around Latin digits as CLDR intends.
 * HTML: `<bdi dir={bidiDirFor("measurement")}>`. Plain text: `isolate(text, bidiDirFor(kind))`.
 */
export function bidiDirFor(kind: ValueKind): BidiDir {
  return LTR_KINDS.has(kind) ? "ltr" : "auto";
}

/* ------------------------------------------------------------------ bound formatter */

export interface FormatterDefaults {
  timeZone?: string;
  fallback?: string;
  /** Wrap every value in bidi isolates (or embeddings) for plain-text channels: receipts, PDFs, SMS and push text, e-mail text parts. Default off (HTML uses `<bdi>`). */
  isolate?: boolean | IsolateMode;
}

/** All formatters bound to one language and defaults. The plain-text and server adapter: `createFormatter("ar", { timeZone: "Africa/Cairo", isolate: true })`. */
export function createFormatter(lang: string, d: FormatterDefaults = {}) {
  const mode: IsolateMode | null = d.isolate === true ? "isolate" : d.isolate ? d.isolate : null;
  const wrap = (kind: ValueKind, s: string) => (mode && s !== (d.fallback ?? DEFAULT_FALLBACK) ? isolateText(s, bidiDirFor(kind), mode) : s);
  const base = { ...(d.fallback === undefined ? {} : { fallback: d.fallback }) };
  const dt = (o: DateTimeOptions | undefined): DateTimeOptions => ({ ...base, ...(d.timeZone ? { timeZone: d.timeZone } : {}), ...o });
  return {
    lang,
    number: (v: DecimalInput, o?: NumberOptions) => wrap("number", formatNumber(v, lang, { ...base, ...o })),
    integer: (v: DecimalInput, o?: Omit<NumberOptions, "minFractionDigits" | "maxFractionDigits">) => wrap("number", formatInteger(v, lang, { ...base, ...o })),
    quantity: (v: DecimalInput, o?: NumberOptions & { unit?: string }) => wrap("quantity", formatQuantity(v, lang, { ...base, ...o })),
    percent: (v: DecimalInput, o?: PercentOptions) => wrap("percent", formatPercent(v, lang, { ...base, ...o })),
    money: (v: DecimalInput, currency: string, o?: MoneyOptions) => wrap("money", formatMoney(v, currency, lang, { ...base, ...o })),
    moneyMinor: (v: number | bigint | string | null | undefined, currency: string, o?: MoneyOptions) => wrap("money", formatMoneyMinor(v, currency, lang, { ...base, ...o })),
    measurement: (v: DecimalInput, unit: string | undefined, o?: MeasurementOptions) => wrap("measurement", formatMeasurement(v, unit, lang, { ...base, ...o })),
    dose: (v: DecimalInput, unit: string | undefined, o?: MeasurementOptions) => wrap("dose", formatDose(v, unit, lang, { ...base, ...o })),
    range: (a: DecimalInput, b: DecimalInput, unit: string | undefined, o?: MeasurementOptions) => wrap("range", formatRange(a, b, unit, lang, { ...base, ...o })),
    date: (v: DateInput, o?: DateTimeOptions) => wrap("date", formatDate(v, lang, dt(o))),
    time: (v: DateInput, o?: DateTimeOptions) => wrap("time", formatTime(v, lang, dt(o))),
    dateTime: (v: DateInput, o?: DateTimeOptions) => wrap("datetime", formatDateTime(v, lang, dt(o))),
    timeRange: (a: DateInput, b: DateInput, o?: DateTimeOptions) => wrap("time", formatTimeRange(a, b, lang, dt(o))),
    appointment: (a: DateInput, b: DateInput, o?: DateTimeOptions) => wrap("datetime", formatAppointmentWindow(a, b, lang, dt(o))),
    phone: (v: string | null | undefined) => wrap("phone", formatPhone(v, base)),
    identifier: (v: string | number | null | undefined) => wrap("identifier", formatIdentifier(v, base)),
  };
}

export type Formatter = ReturnType<typeof createFormatter>;
