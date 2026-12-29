/**
 * React Native adapter for the D-Z formatting contract. No `react-native` import (so it also runs in tests and on servers): it returns plain strings and plain style objects.
 *
 * Hermes and some Android ICU builds ignore `-u-nu-latn` for dates or return Arabic separators; the core already normalises every result, and `probeIntl()` lets the
 * app log or report once at start-up whether the engine honours the contract natively.
 */
import { createFormatter, bidiDirFor, type FormatterDefaults, type ValueKind } from "./core";
import { resolveFormatLocale } from "./locale";
import { isolate } from "./text";

/** A formatter for native screens. Isolation uses embeddings (LRE/RLE + PDF), which older Android and iOS text stacks honour; pass `isolate: false` where `<Text>` already has a style direction. */
export function createNativeFormatter(lang: string, d: FormatterDefaults = {}) {
  return createFormatter(lang, { isolate: "embed", ...d });
}

/** Style fragment for a `<Text>` that shows a value of this kind inside an RTL screen: LTR as a group for clinical values, phone numbers and identifiers. */
export function nativeValueStyle(kind: ValueKind): { writingDirection: "ltr" | "auto"; textAlign?: "left" } {
  return bidiDirFor(kind) === "ltr" ? { writingDirection: "ltr" } : { writingDirection: "auto" };
}

/** Wrap one string for a `<Text>` (embedding mode). */
export function nativeLtr(text: string): string {
  return isolate(text, "ltr", "embed");
}

export interface IntlProbe {
  /** `Intl.NumberFormat` exists and formats. */
  numberFormat: boolean;
  /** The engine returned Latin digits for `ar-EG-u-nu-latn` numbers WITHOUT our post-processing. */
  nativeLatnNumbers: boolean;
  /** Same for dates. `false` is the known Hermes/Android case: the contract still holds, because results are normalised after formatting. */
  nativeLatnDates: boolean;
  /** Arabic locale data exists (a missing ICU would silently fall back to English). */
  arabicLocaleData: boolean;
}

/** One-time engine self-check. Never throws. */
export function probeIntl(): IntlProbe {
  const probe: IntlProbe = { numberFormat: false, nativeLatnNumbers: false, nativeLatnDates: false, arabicLocaleData: false };
  try {
    const loc = resolveFormatLocale("ar");
    const n = new Intl.NumberFormat(loc, { numberingSystem: "latn" }).format(1234.5);
    probe.numberFormat = n.length > 0;
    probe.nativeLatnNumbers = /^[0-9.,]+$/.test(n.replace(/[\u200E\u200F]/g, ""));
    const d = new Intl.DateTimeFormat(loc, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 11, 25)));
    probe.nativeLatnDates = /2026/.test(d);
    probe.arabicLocaleData = new Intl.DateTimeFormat(loc, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 11, 25))) !== "December";
  } catch {
    /* an engine without Intl keeps all flags false; formatters then return fallback text rather than throw */
  }
  return probe;
}
