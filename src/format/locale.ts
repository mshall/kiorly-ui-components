/**
 * Locale resolution for the D-Z formatting contract (docs/FORMATTING-CONTRACT.md).
 *
 * Every Kiorly surface formats with Latin digits 0-9 in ar, en, fr and es. Separators, currency symbol and placement, date order and time cycle stay
 * locale-aware. This file is the only place that decides the Intl locale tag, so the rule cannot drift per product.
 */

/** Languages in the contract. Other languages are accepted and formatted with their own locale plus Latin digits. */
export type FormatLang = "ar" | "en" | "fr" | "es";

/** Default region per language (Egypt-first market). English keeps `en-GB` (24-hour times, day-first dates), matching the products' existing tag. */
export const DEFAULT_LOCALE_BY_LANG: Readonly<Record<FormatLang, string>> = Object.freeze({
  ar: "ar-EG",
  en: "en-GB",
  fr: "fr-FR",
  es: "es-ES",
});

/**
 * Strip any Unicode extension (`-u-...`) and private-use part, keeping `language[-script][-region]`.
 * Invalid input falls back to `en-GB` so a bad tag can never throw inside a render.
 */
function baseTag(input: string | null | undefined): string {
  const raw = (input ?? "").trim().replace(/_/g, "-");
  const cut = raw.split(/-[uxt]-/i)[0] ?? "";
  if (!/^[A-Za-z]{2,3}(-[A-Za-z]{4})?(-([A-Za-z]{2}|\d{3}))?$/.test(cut)) return DEFAULT_LOCALE_BY_LANG.en;
  const parts = cut.split("-");
  const lang = parts[0]!.toLowerCase();
  const rest = parts.slice(1).map((p) => (p.length === 4 ? p[0]!.toUpperCase() + p.slice(1).toLowerCase() : p.length === 2 ? p.toUpperCase() : p));
  if (rest.length === 0 && lang in DEFAULT_LOCALE_BY_LANG) return DEFAULT_LOCALE_BY_LANG[lang as FormatLang];
  return [lang, ...rest].join("-");
}

/** The language part of a tag, lower case (`"ar-EG-u-nu-arab"` gives `"ar"`). */
export function languageOf(input: string | null | undefined): string {
  return baseTag(input).split("-")[0]!.toLowerCase();
}

/** True for a right-to-left language the contract knows (Arabic). Layout direction is still the app's `dir`; this is for number and date presentation. */
export function isRtlLang(input: string | null | undefined): boolean {
  return languageOf(input) === "ar";
}

/**
 * The Intl locale tag every formatter uses: base tag plus `-u-ca-gregory-nu-latn` (Gregorian calendar, Latin digits).
 * Any numbering system or calendar in the input is IGNORED on purpose: the contract is Latin digits in every language and
 * Gregorian dates in clinical and financial records. (Keywords in a Unicode extension must be alphabetical: `ca` before `nu`.)
 */
export function resolveFormatLocale(input?: string | null): string {
  return `${baseTag(input)}-u-ca-gregory-nu-latn`;
}
