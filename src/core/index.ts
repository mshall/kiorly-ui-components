/** Framework-free helpers. No DOM access at import time, safe for SSR and React Native Web. */

export type ClassValue = string | false | null | undefined | 0;

/** Join class names, dropping falsy values. Deliberately tiny; products that want Tailwind merge semantics wrap this themselves. */
export function cx(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}

export type Direction = "ltr" | "rtl";

/** Languages written right to left. Extend through `registerRtlLanguage` (extension point), never by editing this list in a product. */
const RTL = new Set(["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv"]);

export function registerRtlLanguage(code: string): void {
  RTL.add(code.toLowerCase().split("-")[0]!);
}

/** `ar`, `ar-EG`, `AR_eg` -> true. Empty or unknown -> false. */
export function isRtlLanguage(lang: string | null | undefined): boolean {
  if (!lang) return false;
  return RTL.has(lang.toLowerCase().split(/[-_]/)[0]!);
}

export function directionFor(lang: string | null | undefined): Direction {
  return isRtlLanguage(lang) ? "rtl" : "ltr";
}

export type ThemeName = "light" | "dark" | "auto";

export interface ApplyThemeOptions {
  theme?: ThemeName;
  dir?: Direction;
  lang?: string;
  /** Product accent context, e.g. `clinic`, `pharmacy`, `laboratory`. Presentation only: it never grants access. */
  product?: string;
}

/** Set the documented root attributes (`data-theme`, `dir`, `lang`, `data-kiorly-product`) on an element. Returns a function that restores the previous values. */
export function applyTheme(el: Pick<Element, "setAttribute" | "getAttribute" | "removeAttribute">, o: ApplyThemeOptions): () => void {
  const map: Array<[string, string | undefined]> = [
    ["data-theme", o.theme],
    ["dir", o.dir ?? (o.lang ? directionFor(o.lang) : undefined)],
    ["lang", o.lang],
    ["data-kiorly-product", o.product],
  ];
  const prev = map.map(([k]) => [k, el.getAttribute(k)] as const);
  for (const [k, v] of map) if (v !== undefined) el.setAttribute(k, v);
  return () => {
    for (const [k, v] of prev) v === null ? el.removeAttribute(k) : el.setAttribute(k, v);
  };
}

/** Dev-only warning, silent in production builds and when `process` does not exist. */
export function devWarn(condition: boolean, message: string): void {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  if (condition && env?.NODE_ENV !== "production") console.warn(`[kiorly-ui] ${message}`);
}
