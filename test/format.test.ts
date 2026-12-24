import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  bidiDirFor,
  createFormatter,
  currencyMinorDigits,
  formatAppointmentWindow,
  formatDate,
  formatDateTime,
  formatDose,
  formatIdentifier,
  formatInteger,
  formatMeasurement,
  formatMoney,
  formatMoneyMinor,
  formatNumber,
  formatPercent,
  formatPhone,
  formatQuantity,
  formatRange,
  formatTime,
  formatTimeRange,
  isolate,
  latinDigits,
  latinNumerals,
  latinizeText,
  normalizePhone,
  resolveFormatLocale,
  stripBidiMarks,
} from "../src/format";
import { createNativeFormatter, nativeLtr, nativeValueStyle, probeIntl } from "../src/format/native";

const LANGS = ["ar", "en", "fr", "es"] as const;
const CURRENCIES = ["EGP", "AED", "USD", "EUR"] as const;
/** Arabic-Indic and Persian digits, Arabic decimal, thousands and percent signs: none may ever appear in a formatted value. */
const NON_LATIN = /[\u0660-\u0669\u06F0-\u06F9\u066A-\u066C]/;
/** Make invisible characters visible so the decision table below can be read and reviewed. */
const vis = (s: string) => s.replace(/\u200F/g, "<RLM>").replace(/\u200E/g, "<LRM>").replace(/\u00A0/g, "<NBSP>").replace(/\u202F/g, "<NNBSP>");

const CAIRO = { timeZone: "Africa/Cairo" } as const;
const INSTANT = new Date(Date.UTC(2026, 11, 5, 15, 5, 9)); // 5 Dec 2026 17:05:09 in Cairo

describe("locale resolution", () => {
  it.each([
    ["ar", "ar-EG-u-ca-gregory-nu-latn"],
    ["en", "en-GB-u-ca-gregory-nu-latn"],
    ["fr", "fr-FR-u-ca-gregory-nu-latn"],
    ["es", "es-ES-u-ca-gregory-nu-latn"],
    ["ar-SA", "ar-SA-u-ca-gregory-nu-latn"],
    ["en-US", "en-US-u-ca-gregory-nu-latn"],
    ["ar_EG", "ar-EG-u-ca-gregory-nu-latn"],
    ["ar-EG-u-nu-arab", "ar-EG-u-ca-gregory-nu-latn"],
    ["ar-SA-u-ca-islamic-nu-arab", "ar-SA-u-ca-gregory-nu-latn"],
    ["AR", "ar-EG-u-ca-gregory-nu-latn"],
    ["", "en-GB-u-ca-gregory-nu-latn"],
    ["not a locale", "en-GB-u-ca-gregory-nu-latn"],
    [undefined, "en-GB-u-ca-gregory-nu-latn"],
  ])("%s -> %s", (input, expected) => expect(resolveFormatLocale(input)).toBe(expected));

  it("ignores an Arabic-Indic or Hijri request: the contract is Latin digits and Gregorian dates", () => {
    expect(formatNumber(1234, "ar-EG-u-nu-arab")).toBe("1,234");
    expect(formatDate("2026-12-05", "ar-SA-u-ca-islamic")).not.toMatch(/\u0660|\u06F0|1448/);
  });
});

describe("numbers: decision table per language (digits Latin, separators per locale rule)", () => {
  const table: Record<(typeof LANGS)[number], { n: string; four: string; pct: string }> = {
    ar: { n: "1,234,567.891", four: "1,234.5", pct: "92.5<LRM>%<LRM>" },
    en: { n: "1,234,567.891", four: "1,234.5", pct: "92.5%" },
    fr: { n: "1<NNBSP>234<NNBSP>567,891", four: "1<NNBSP>234,5", pct: "92,5<NBSP>%" },
    es: { n: "1.234.567,891", four: "1.234,5", pct: "92,5<NBSP>%" },
  };
  it.each(LANGS)("%s", (l) => {
    expect(vis(formatNumber(1234567.891, l))).toBe(table[l].n);
    expect(vis(formatNumber(1234.5, l, { grouping: "always" }))).toBe(table[l].four);
    expect(vis(formatPercent(0.925, l))).toBe(table[l].pct);
    expect(vis(formatPercent(92.5, l, { of: "percent" }))).toBe(table[l].pct);
  });

  it("es leaves 4-digit numbers ungrouped by locale rule (CLDR minimum grouping 2); grouping 'always' groups them", () => {
    expect(formatNumber(1234.5, "es")).toBe("1234,5");
    expect(formatNumber(1234.5, "es", { grouping: "always" })).toBe("1.234,5");
    expect(formatMoney(1234.5, "EGP", "es", { display: "code", grouping: "always" })).toBe("1.234,50\u00A0EGP");
  });

  it("integers round, never show decimals; quantities keep up to 3 decimals", () => {
    expect(formatInteger(1234.5, "en")).toBe("1,235");
    expect(formatInteger("٣٫٤", "ar")).toBe("3");
    expect(formatQuantity(0.5, "en", { unit: "tablet" })).toBe("0.5\u00A0tablet");
    expect(formatQuantity(12000, "es")).toBe("12.000");
  });

  it("Arabic-Indic and Persian input digits are accepted and displayed Latin", () => {
    expect(formatNumber("١٢٣٤٫٥", "ar")).toBe("1,234.5");
    expect(formatNumber("۱۲۳", "fr")).toBe("123");
  });

  it("negative numbers and signDisplay", () => {
    expect(formatNumber(-1234.5, "en")).toBe("-1,234.5");
    expect(vis(formatNumber(-1234.5, "ar"))).toBe("<LRM>-1,234.5");
    expect(formatNumber(5, "en", { signDisplay: "always" })).toBe("+5");
  });
});

describe("money: EGP, AED, USD, EUR in ar, en, fr, es", () => {
  it("code display is exact and identical in structure per language", () => {
    expect(vis(formatMoney(1234.5, "EGP", "en", { display: "code" }))).toBe("EGP<NBSP>1,234.50");
    expect(vis(formatMoney(1234.5, "EGP", "ar", { display: "code" }))).toBe("<RLM>1,234.50<NBSP>EGP");
    expect(vis(formatMoney(1234.5, "AED", "fr", { display: "code" }))).toBe("1<NNBSP>234,50<NBSP>AED");
    expect(vis(formatMoney(1234.5, "USD", "es", { display: "code" }))).toBe("1234,50<NBSP>USD");
  });

  it.each(LANGS.flatMap((l) => CURRENCIES.map((c) => [l, c] as const)))("%s %s: Latin digits, two decimals, symbol present, never Arabic-Indic", (l, c) => {
    const s = formatMoney(-1234567.5, c, l);
    expect(s).not.toMatch(NON_LATIN);
    expect(s).toMatch(l === "es" || l === "fr" ? /567,50/ : /567\.50/);
    expect(s).toMatch(/1.?234.?567/);
    expect(s.replace(/[\d.,\s\u200E\u200F\u00A0\u202F-]/g, "").length).toBeGreaterThan(0); // some currency text
  });

  it("symbol placement follows the locale: before the number in en, after it in ar, fr and es", () => {
    const strip = (s: string) => s.replace(/[\u200E\u200F]/g, "");
    expect(strip(formatMoney(5, "EGP", "en"))).toMatch(/^EGP\u00A05\.00$/);
    expect(strip(formatMoney(5, "EGP", "ar"))).toMatch(/^5\.00\u00A0.+$/u);
    expect(strip(formatMoney(5, "EUR", "fr"))).toBe("5,00\u00A0\u20AC");
    expect(strip(formatMoney(5, "EUR", "es"))).toBe("5,00\u00A0\u20AC");
    expect(strip(formatMoney(5, "EUR", "en"))).toBe("\u20AC5.00");
  });

  it("whole and fixed fraction digits", () => {
    expect(formatMoney(1234.56, "USD", "en", { fractionDigits: "whole", display: "code" })).toBe("USD\u00A01,235");
    expect(formatMoney(1234.5, "USD", "en", { fractionDigits: 3, display: "code" })).toBe("USD\u00A01,234.500");
  });

  it("minor units are exact (no float division) and use the currency's own exponent", () => {
    expect(currencyMinorDigits("EGP")).toBe(2);
    expect(currencyMinorDigits("JPY")).toBe(0);
    expect(currencyMinorDigits("KWD")).toBe(3);
    expect(currencyMinorDigits("nope")).toBe(2);
    expect(formatMoneyMinor(123450, "EGP", "en", { display: "code" })).toBe("EGP\u00A01,234.50");
    expect(formatMoneyMinor(5, "EGP", "en", { display: "code" })).toBe("EGP\u00A00.05");
    expect(formatMoneyMinor(0, "EGP", "en", { display: "code" })).toBe("EGP\u00A00.00");
    expect(formatMoneyMinor(-5, "EGP", "en", { display: "code" })).toBe("-EGP\u00A00.05");
    expect(formatMoneyMinor("-0", "EGP", "en", { display: "code" })).toBe("EGP\u00A00.00");
    expect(formatMoneyMinor(1234, "JPY", "en", { display: "code" })).toBe("JPY\u00A01,234");
    expect(formatMoneyMinor(1234567, "KWD", "en", { display: "code" })).toBe("KWD\u00A01,234.567");
    expect(formatMoneyMinor(9007199254740993n, "EGP", "en", { display: "code" })).toBe("EGP\u00A090,071,992,547,409.93");
    expect(formatMoneyMinor("١٢٣٤٥٠", "EGP", "en", { display: "code" })).toBe("EGP\u00A01,234.50");
    expect(formatMoneyMinor(12.5, "EGP", "en")).toBe("\u2014");
    expect(formatMoneyMinor("12.5", "EGP", "en")).toBe("\u2014");
  });

  it("an invalid currency code never throws: number then the raw code", () => {
    expect(formatMoney(5, "EG", "en")).toBe("5.00\u00A0EG");
    expect(formatMoney(5, "", "en")).toBe("5.00\u00A0");
  });

  it("lower-case codes work", () => expect(formatMoney(5, "egp", "en", { display: "code" })).toBe("EGP\u00A05.00"));
});

describe("clinical measurements, doses and ranges: value and unit stay one group", () => {
  it.each([
    ["ar", "92\u00A0mg/dL", "1.5\u00A0mmol/L", "37.5\u00B0C"],
    ["en", "92\u00A0mg/dL", "1.5\u00A0mmol/L", "37.5\u00B0C"],
    ["fr", "92\u00A0mg/dL", "1,5\u00A0mmol/L", "37,5\u00B0C"],
    ["es", "92\u00A0mg/dL", "1,5\u00A0mmol/L", "37,5\u00B0C"],
  ])("%s", (l, a, b, c) => {
    expect(formatMeasurement(92, "mg/dL", l)).toBe(a);
    expect(formatMeasurement(1.5, "mmol/L", l)).toBe(b);
    expect(formatMeasurement(37.5, "\u00B0C", l)).toBe(c);
  });

  it("no thousands separator on a clinical value unless asked (1,5 vs 1,500 is a misreading risk)", () => {
    expect(formatMeasurement(1500, "mg", "en")).toBe("1500\u00A0mg");
    expect(formatMeasurement(1500, "mg", "fr")).toBe("1500\u00A0mg");
    expect(formatMeasurement(1500, "mg", "en", { grouping: true })).toBe("1,500\u00A0mg");
  });

  it("doses keep up to three decimals, trim trailing zeros, honour fixed digits", () => {
    expect(formatDose(0.5, "mg", "en")).toBe("0.5\u00A0mg");
    expect(formatDose(0.125, "mg", "ar")).toBe("0.125\u00A0mg");
    expect(formatDose(500, "mg", "en")).toBe("500\u00A0mg");
    expect(formatDose(2.5, "mL", "fr")).toBe("2,5\u00A0mL");
    expect(formatDose(2, "mL", "en", { minFractionDigits: 1 })).toBe("2.0\u00A0mL");
    expect(formatDose("٢٫٥", "mL", "ar")).toBe("2.5\u00A0mL");
  });

  it("units are never translated, re-cased or reordered; Arabic-Indic digits inside a unit become Latin", () => {
    expect(formatMeasurement(4.5, "10^3/\u00B5L", "ar")).toBe("4.5\u00A010^3/\u00B5L");
    expect(formatMeasurement(4.5, "10^\u0663/\u00B5L", "ar")).toBe("4.5\u00A010^3/\u00B5L");
    expect(formatMeasurement(7, undefined, "en")).toBe("7");
    expect(formatMeasurement(7, "  ", "en")).toBe("7");
  });

  it("percent as a unit attaches without a space", () => expect(formatMeasurement(98, "%", "en")).toBe("98%"));

  it("ranges: en dash, one unit at the end, spaced dash when a negative number is involved, both ends required", () => {
    expect(formatRange(5, 10, "mg", "en")).toBe("5\u201310\u00A0mg");
    expect(formatRange(0.5, 1.5, "mg", "fr")).toBe("0,5\u20131,5\u00A0mg");
    expect(formatRange(-5, 5, "mmHg", "en")).toBe("-5 \u2013 5\u00A0mmHg");
    expect(formatRange(5, null, "mg", "en")).toBe("\u2014");
    expect(formatRange("٥", "١٠", "mg", "ar")).toBe("5\u201310\u00A0mg");
  });
});

describe("dates and times: locale order and cycle, Latin digits, Gregorian", () => {
  it("numeric date in each language, 4-digit year, clinic zone", () => {
    expect(vis(formatDate(INSTANT, "ar", CAIRO))).toBe("05<RLM>/12<RLM>/2026");
    expect(formatDate(INSTANT, "en", CAIRO)).toBe("05/12/2026");
    expect(formatDate(INSTANT, "fr", CAIRO)).toBe("05/12/2026");
    expect(formatDate(INSTANT, "es", CAIRO)).toBe("05/12/2026");
    expect(formatDate(INSTANT, "en-US", CAIRO)).toBe("12/05/2026");
  });

  it("times: ar 12-hour (م/ص), en/fr/es 24-hour with two hour digits", () => {
    expect(formatTime(INSTANT, "ar", CAIRO)).toBe("5:05 \u0645");
    expect(formatTime(INSTANT, "en", CAIRO)).toBe("17:05");
    expect(formatTime(INSTANT, "fr", CAIRO)).toBe("17:05");
    expect(formatTime(INSTANT, "es", CAIRO)).toBe("17:05");
    expect(formatTime(new Date(Date.UTC(2026, 11, 5, 6, 30)), "en", CAIRO)).toBe("08:30");
    expect(formatTime(INSTANT, "en-US", CAIRO)).toBe("5:05 PM");
  });

  it("hour12 can be forced; h23 never prints 24:xx", () => {
    expect(formatTime(INSTANT, "en", { ...CAIRO, hour12: true })).toBe("5:05 pm");
    expect(formatTime(new Date(Date.UTC(2026, 11, 4, 22, 5)), "ar", { ...CAIRO, hour12: false })).toBe("00:05");
    expect(formatTime(INSTANT, "en", { ...CAIRO, seconds: true })).toBe("17:05:09");
  });

  it("month names are Gregorian words in the language, digits Latin", () => {
    expect(formatDate(INSTANT, "ar", { ...CAIRO, style: "long" })).toBe("5 \u062F\u064A\u0633\u0645\u0628\u0631 2026");
    expect(formatDate(INSTANT, "en", { ...CAIRO, style: "medium" })).toBe("5 Dec 2026");
    expect(formatDate(INSTANT, "fr", { ...CAIRO, style: "long" })).toBe("5 d\u00E9cembre 2026");
    expect(formatDate(INSTANT, "es", { ...CAIRO, style: "long" })).toBe("5 de diciembre de 2026");
    expect(formatDate(INSTANT, "en", { ...CAIRO, style: "full" })).toBe("Saturday, 5 December 2026");
  });

  it("ar-SA does not switch to the Hijri calendar", () => {
    const s = formatDate(INSTANT, "ar-SA", CAIRO);
    expect(s).toContain("2026");
    expect(s).not.toMatch(/144\d/);
  });

  it("timezone: the same instant is a different day in different zones; a floating date never shifts", () => {
    const late = new Date(Date.UTC(2026, 11, 5, 23, 30));
    expect(formatDate(late, "en", { timeZone: "UTC" })).toBe("05/12/2026");
    expect(formatDate(late, "en", CAIRO)).toBe("06/12/2026");
    expect(formatDate("2026-12-05", "en", { timeZone: "Pacific/Kiritimati" })).toBe("05/12/2026");
    expect(formatDate("2026-12-05", "en", { timeZone: "Pacific/Pago_Pago" })).toBe("05/12/2026");
    expect(formatTime("09:30", "en", { timeZone: "Asia/Tokyo" })).toBe("09:30");
    expect(formatTime("09:30", "ar")).toBe("9:30 \u0635");
  });

  it("date and time together", () => {
    expect(formatDateTime(INSTANT, "en", CAIRO)).toBe("05/12/2026, 17:05");
    expect(formatDateTime(INSTANT, "fr", CAIRO)).toBe("05/12/2026 17:05");
    expect(vis(formatDateTime(INSTANT, "ar", CAIRO))).toBe("05<RLM>/12<RLM>/2026\u060C 5:05 \u0645");
  });

  it("appointment windows: date once for a same-day slot, both date-times when overnight", () => {
    expect(formatAppointmentWindow("2026-12-05T13:00:00Z", "2026-12-05T13:30:00Z", "en", CAIRO)).toBe("05/12/2026, 15:00\u201315:30");
    expect(formatAppointmentWindow("2026-12-05T13:00:00Z", "2026-12-05T13:30:00Z", "fr", CAIRO)).toBe("05/12/2026 15:00\u201315:30");
    expect(vis(formatAppointmentWindow("2026-12-05T13:00:00Z", "2026-12-05T13:30:00Z", "ar", CAIRO))).toBe("05<RLM>/12<RLM>/2026\u060C 3:00 \u0645\u20133:30 \u0645");
    expect(formatAppointmentWindow("2026-12-05T21:00:00Z", "2026-12-05T23:30:00Z", "en", CAIRO)).toBe("05/12/2026, 23:00 \u2013 06/12/2026, 01:30");
    expect(formatTimeRange("2026-12-05T13:00:00Z", "bad", "en", CAIRO)).toBe("\u2014");
    expect(formatAppointmentWindow(null, "2026-12-05T13:30:00Z", "en", CAIRO)).toBe("\u2014");
  });

  it("invalid dates fall back; 31 February is not rolled over", () => {
    expect(formatDate("2026-02-31", "en")).toBe("\u2014");
    expect(formatDate("nope", "en")).toBe("\u2014");
    expect(formatDate(new Date("x"), "en")).toBe("\u2014");
    expect(formatTime("25:00", "en")).toBe("\u2014");
    expect(formatDate("2026-12-05", "en", { timeZone: "Not/AZone" })).toBe("05/12/2026"); // floating input ignores the zone
    expect(formatDate(INSTANT, "en", { timeZone: "Not/AZone" })).toBe("\u2014"); // bad zone on an instant: fallback, no throw
  });

  it("Arabic-Indic date input is accepted", () => expect(formatDate("\u0662\u0660\u0662\u0666-\u0661\u0662-\u0660\u0665", "en")).toBe("05/12/2026"));
});

describe("phone numbers, identifiers and free text", () => {
  it("phone: Latin digits, separators kept, bidi marks removed", () => {
    expect(formatPhone("+\u0662\u0660 \u0661\u0660\u0660 \u0661\u0662\u0663 \u0664\u0665\u0666\u0667")).toBe("+20 100 123 4567");
    expect(formatPhone("\u200E+20 (100) 123-4567\u200F")).toBe("+20 (100) 123-4567");
    expect(formatPhone("  ")).toBe("\u2014");
    expect(formatPhone(null)).toBe("\u2014");
    expect(normalizePhone("00\u0662\u0660 100-123 4567")).toBe("+201001234567");
    expect(normalizePhone("+20 (100) 123 4567")).toBe("+201001234567");
    expect(normalizePhone("0100 123 4567")).toBe("01001234567");
    expect(normalizePhone("abc")).toBe("");
  });

  it("identifier: Latin digits, letters untouched, bidi removed", () => {
    expect(formatIdentifier("MRN-\u0660\u0661\u0662\u0663\u0664")).toBe("MRN-01234");
    expect(formatIdentifier("\u06F2\u06F9\u06F8\u06F0\u06F1")).toBe("29801");
    expect(formatIdentifier(12345)).toBe("12345");
    expect(formatIdentifier("")).toBe("\u2014");
  });

  it("address and note text: digits only", () => {
    expect(latinizeText("\u0661\u0662 \u0634\u0627\u0631\u0639 \u0627\u0644\u062A\u062D\u0631\u064A\u0631\u060C \u0627\u0644\u0642\u0627\u0647\u0631\u0629 \u0661\u0661\u0663\u0661\u0661")).toBe("12 \u0634\u0627\u0631\u0639 \u0627\u0644\u062A\u062D\u0631\u064A\u0631\u060C \u0627\u0644\u0642\u0627\u0647\u0631\u0629 11311");
    expect(latinDigits("\u066B")).toBe("\u066B"); // only digits are converted
    expect(latinNumerals("\u0661\u066C\u0662\u0663\u0664\u066B\u0665 \u066A")).toBe("1,234.5 %");
  });
});

describe("unknown is never shown as zero or NaN", () => {
  const bad: unknown[] = [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, "abc", "", "1e3", "1,5", {}];
  it.each(bad.map((b) => [String(b), b]))("%s", (_n, b) => {
    const v = b as never;
    for (const l of LANGS) {
      expect(formatNumber(v, l)).toBe("\u2014");
      expect(formatMoney(v, "EGP", l)).toBe("\u2014");
      expect(formatMeasurement(v, "mg", l)).toBe("\u2014");
      expect(formatDose(v, "mg", l)).toBe("\u2014");
      expect(formatPercent(v, l)).toBe("\u2014");
      expect(formatQuantity(v, l, { unit: "x" })).toBe("\u2014");
    }
  });
  it("custom fallback", () => expect(formatNumber(null, "en", { fallback: "n/a" })).toBe("n/a"));
  it("zero is a real value", () => {
    expect(formatNumber(0, "en")).toBe("0");
    expect(formatDose(0, "mg", "en")).toBe("0\u00A0mg");
    expect(formatMoney(0, "EGP", "en", { display: "code" })).toBe("EGP\u00A00.00");
  });
});

describe("invariant: no Arabic-Indic digit or Arabic separator in any output, any language", () => {
  const samples = (l: string) => [
    formatNumber(1234567.891, l),
    formatNumber(-0.5, l, { compact: true }),
    formatInteger(98765, l),
    formatQuantity(1200, l, { unit: "\u0639\u0644\u0628\u0629" }),
    formatPercent(0.37, l),
    ...CURRENCIES.map((c) => formatMoney(98765.43, c, l)),
    ...CURRENCIES.map((c) => formatMoneyMinor(9876543, c, l)),
    formatMeasurement(92, "mg/dL", l),
    formatDose(0.25, "mg", l),
    formatRange(1, 2, "mL", l),
    formatDate(INSTANT, l, CAIRO),
    formatDate(INSTANT, l, { ...CAIRO, style: "full" }),
    formatTime(INSTANT, l, CAIRO),
    formatDateTime(INSTANT, l, CAIRO),
    formatAppointmentWindow(INSTANT, new Date(INSTANT.getTime() + 1800_000), l, CAIRO),
  ];
  it.each(["ar", "ar-EG", "ar-SA", "ar-AE", "ar-EG-u-nu-arab", "en", "en-US", "fr", "fr-CA", "es", "es-MX", "fa", "ur", "he", "de"])("%s", (l) => {
    for (const s of samples(l)) expect(s, s).not.toMatch(NON_LATIN);
  });
});

describe("engines that ignore -u-nu-latn (older Hermes, some Android ICU): output is still normalised", () => {
  it("normalises Arabic-Indic digits and separators produced by the engine", () => {
    const Real = Intl.NumberFormat;
    const toArab = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d))).replace(/,/g, "\u066C").replace(/\./g, "\u066B");
    class Fake extends Real {
      override format(v: number | bigint): string {
        return toArab(super.format(v as number));
      }
    }
    vi.stubGlobal("Intl", { ...Intl, NumberFormat: Fake, DateTimeFormat: Intl.DateTimeFormat });
    try {
      expect(formatNumber(1234567.123456, "ar", { maxFractionDigits: 6 })).toBe("1,234,567.123456");
      expect(formatMoney(1234.5, "EGP", "ar", { display: "code", fractionDigits: 2 }).replace(/[\u200E\u200F]/g, "")).toBe("1,234.50\u00A0EGP");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("bidi: clinical values are one LTR group, plain-text channels can isolate", () => {
  it("bidiDirFor", () => {
    for (const k of ["measurement", "dose", "range", "phone", "identifier", "number", "percent", "quantity"] as const) expect(bidiDirFor(k)).toBe("ltr");
    for (const k of ["money", "date", "time", "datetime", "address", "text"] as const) expect(bidiDirFor(k)).toBe("auto");
  });

  it("isolate wraps once, supports embeddings and is idempotent; empty stays empty", () => {
    expect(isolate("92 mg/dL")).toBe("\u206692 mg/dL\u2069");
    expect(isolate(isolate("92"))).toBe("\u206692\u2069");
    expect(isolate("92", "rtl")).toBe("\u206792\u2069");
    expect(isolate("92", "auto")).toBe("\u206892\u2069");
    expect(isolate("92", "ltr", "embed")).toBe("\u202A92\u202C");
    expect(isolate(isolate("92", "ltr", "embed"), "ltr", "embed")).toBe("\u202A92\u202C");
    expect(isolate("")).toBe("");
  });

  it("stripBidiMarks removes marks for search keys and exports, and the stripped value is the plain digits", () => {
    expect(stripBidiMarks("\u200F1,234.50\u00A0EGP\u200E")).toBe("1,234.50\u00A0EGP");
    expect(stripBidiMarks("\u206692\u2069")).toBe("92");
  });

  it("createFormatter isolates for receipts and PDFs; the fallback is not wrapped", () => {
    const f = createFormatter("ar", { timeZone: "Africa/Cairo", isolate: true });
    expect(f.measurement(92, "mg/dL")).toBe("\u206692\u00A0mg/dL\u2069");
    expect(f.phone("+\u0662\u0660 100")).toBe("\u2066+20 100\u2069");
    expect(f.measurement(null, "mg")).toBe("\u2014");
    expect(f.money(10, "EGP").startsWith("\u2068")).toBe(true);
    expect(stripBidiMarks(f.date("2026-12-05"))).toBe("05/12/2026");
    expect(stripBidiMarks(f.time("2026-12-05T13:00:00Z"))).toBe("3:00 \u0645");
    const plain = createFormatter("fr", { timeZone: "Africa/Cairo" });
    expect(plain.dose(0.5, "mg")).toBe("0,5\u00A0mg");
    expect(plain.appointment("2026-12-05T13:00:00Z", "2026-12-05T13:30:00Z")).toBe("05/12/2026 15:00\u201315:30");
  });
});

describe("React Native adapter", () => {
  it("uses embeddings (LRE/PDF) by default and gives the style fragment", () => {
    const f = createNativeFormatter("ar");
    expect(f.dose(500, "mg")).toBe("\u202A500\u00A0mg\u202C");
    expect(nativeLtr("92")).toBe("\u202A92\u202C");
    expect(nativeValueStyle("measurement")).toEqual({ writingDirection: "ltr" });
    expect(nativeValueStyle("money")).toEqual({ writingDirection: "auto" });
  });
  it("probeIntl reports a working engine and never throws", () => {
    const p = probeIntl();
    expect(p.numberFormat).toBe(true);
    expect(p.nativeLatnNumbers).toBe(true);
    expect(p.arabicLocaleData).toBe(true);
  });
});

describe("module hygiene", () => {
  it("src/format has no DOM, React, process or import-time side effects", () => {
    const dir = join(process.cwd(), "src/format");
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), "utf8");
      expect(text, f).not.toMatch(/\b(document|window|localStorage|navigator)\./);
      expect(text, f).not.toMatch(/from ["'](react|react-dom|react-native|preact)/);
      expect(text, f).not.toMatch(/\bprocess\./);
    }
  });
});
