/**
 * Numerals and input normalisation.
 *
 * Founder decision (28 Nov 2026): Western digits 0-9 on every surface, in Arabic and in English, unless the user explicitly chose Arabic-Indic
 * digits (`<html data-numerals="arab">`). This module is the single home of that rule. Unlike the earlier per-product copies it has NO import-time side
 * effect: call `installWesternDigits()` once in the app entry. The global marker `__kxWesternDigits` is kept so a product that still holds an older
 * copy and this module never wrap `Intl` twice.
 */

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXT_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Convert Arabic-Indic and Persian digits to 0-9. Use on phone, code and numeric inputs before validation or submit. Other characters are untouched. */
export function toWesternDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const a = ARABIC_INDIC.indexOf(ch);
    const b = a < 0 ? EXT_ARABIC_INDIC.indexOf(ch) : -1;
    out += a >= 0 ? String(a) : b >= 0 ? String(b) : ch;
  }
  return out;
}

/** Digits only (after conversion), e.g. `"+٢٠ 100 123"` -> `"20100123"`. */
export function digitsOnly(input: string): string {
  return toWesternDigits(input).replace(/\D+/g, "");
}

const MARK = "__kxWesternDigits";

/** Add `-u-nu-latn` to Arabic locales. An explicit `numberingSystem` option or `-nu-` extension always wins; so does `data-numerals="arab"` on the root. */
export function westernLocale(loc: unknown, options?: { numberingSystem?: string } | null): unknown {
  if (options && typeof options === "object" && options.numberingSystem) return loc;
  if (typeof document !== "undefined" && document.documentElement.dataset.numerals === "arab") return loc;
  const one = (l: unknown): unknown => {
    if (typeof l !== "string") return l;
    if (!/^ar(-|$)/i.test(l) || /-nu-/i.test(l)) return l;
    return /-u-/i.test(l) ? `${l}-nu-latn` : `${l}-u-nu-latn`;
  };
  if (loc === undefined || loc === null) {
    const doc = typeof document !== "undefined" ? document.documentElement.lang : "";
    const nav = typeof navigator !== "undefined" ? navigator.language : "";
    const base = doc || nav;
    return base ? one(base) : loc;
  }
  return Array.isArray(loc) ? loc.map(one) : one(loc);
}

/* eslint-disable @typescript-eslint/no-explicit-any -- a constructor wrapper must stay generic over the three Intl constructors */
function wrapCtor(orig: any): any {
  return new Proxy(orig, {
    construct: (t: any, args: any[], nt: any) => Reflect.construct(t, [westernLocale(args[0], args[1]), args[1]], nt),
    apply: (t: any, thisArg: any, args: any[]) => Reflect.apply(t, thisArg, [westernLocale(args[0], args[1]), args[1]]),
  });
}

/** Idempotent, no-op where `Intl` is missing, never throws. */
export function installWesternDigits(): void {
  const g = globalThis as unknown as Record<string, unknown>;
  if (typeof Intl === "undefined" || g[MARK]) return;
  g[MARK] = true;
  try {
    const I = Intl as any;
    for (const k of ["NumberFormat", "DateTimeFormat", "RelativeTimeFormat"]) if (typeof I[k] === "function") I[k] = wrapCtor(I[k]);
    const patch = (proto: any, name: string) => {
      const orig = proto[name];
      if (typeof orig !== "function") return;
      Object.defineProperty(proto, name, {
        configurable: true,
        writable: true,
        value: function (this: unknown, loc?: unknown, opts?: { numberingSystem?: string }) {
          return orig.call(this, westernLocale(loc, opts), opts);
        },
      });
    };
    patch(Number.prototype, "toLocaleString");
    for (const n of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]) patch(Date.prototype, n);
    if (typeof BigInt !== "undefined") patch(BigInt.prototype, "toLocaleString");
  } catch {
    /* never block the app over a formatting nicety */
  }
}

export { toInputValue, fromInputValue, type DateTimeKind } from "./datetime";
