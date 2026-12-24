/**
 * Text-level normalisation: digits, separators and bidi marks. Pure string functions, safe in Node, browsers and Hermes.
 * They only change what is DISPLAYED or exported; stored values are never rewritten by this module.
 */

const ARABIC_INDIC_0 = 0x0660;
const EXT_ARABIC_INDIC_0 = 0x06f0;

/** Arabic-Indic (U+0660-0669) and Extended Arabic-Indic / Persian (U+06F0-06F9) digits to 0-9. Everything else is untouched. */
export function latinDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const c = ch.codePointAt(0)!;
    if (c >= ARABIC_INDIC_0 && c <= ARABIC_INDIC_0 + 9) out += String(c - ARABIC_INDIC_0);
    else if (c >= EXT_ARABIC_INDIC_0 && c <= EXT_ARABIC_INDIC_0 + 9) out += String(c - EXT_ARABIC_INDIC_0);
    else out += ch;
  }
  return out;
}

/**
 * Latin digits AND Latin separators for engine output. Some engines (older Hermes, some Android ICU builds) ignore `-u-nu-latn` for dates or return the
 * Arabic decimal (U+066B), thousands (U+066C) and percent (U+066A) signs next to Latin digits. The contract renders `.` `,` and `%` in that case.
 */
export function latinNumerals(input: string): string {
  return latinDigits(input).replace(/\u066B/g, ".").replace(/\u066C/g, ",").replace(/\u066A/g, "%");
}

/** Display-only cleanup of free text such as an address line or a note typed with Arabic-Indic digits. Same as `latinDigits`; named for intent at call sites. */
export const latinizeText = latinDigits;

/** Bidi controls and zero-width marks: LRM, RLM, ALM, the explicit embeddings and isolates, ZWSP, ZWNJ, ZWJ, BOM. */
const BIDI_AND_ZERO_WIDTH = /[\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/** Remove bidi and zero-width marks. Use for search keys, CSV and data export, copy-to-clipboard and comparisons, never for on-screen text in a mixed-direction line. */
export function stripBidiMarks(input: string): string {
  return input.replace(BIDI_AND_ZERO_WIDTH, "");
}

export type BidiDir = "ltr" | "rtl" | "auto";
export type IsolateMode = "isolate" | "embed";

const ISOLATE: Record<BidiDir, string> = { ltr: "\u2066", rtl: "\u2067", auto: "\u2068" };
const EMBED: Record<Exclude<BidiDir, "auto">, string> = { ltr: "\u202A", rtl: "\u202B" };

/**
 * Wrap a value so it keeps its own direction inside a sentence of another direction, for PLAIN TEXT channels (receipts, PDFs, push and SMS text, logs).
 * In HTML prefer `<bdi dir="ltr">` (see `bidiDirFor`). `mode: "embed"` uses LRE/RLE + PDF for engines without isolate support (older Android text stacks, thermal printers).
 * Idempotent: an already wrapped value is returned as is.
 */
export function isolate(text: string, dir: BidiDir = "ltr", mode: IsolateMode = "isolate"): string {
  if (text === "") return text;
  if (mode === "embed") {
    const open = dir === "auto" ? EMBED.ltr : EMBED[dir];
    return text.startsWith(open) && text.endsWith("\u202C") ? text : `${open}${text}\u202C`;
  }
  const open = ISOLATE[dir];
  return text.startsWith(open) && text.endsWith("\u2069") ? text : `${open}${text}\u2069`;
}
