import { ar, en, type StringKey } from "./packs";

export { type StringKey } from "./packs";
export type StringMap = Partial<Record<StringKey | (string & {}), string>>;
export type Translate = (key: StringKey, vars?: Record<string, string | number>) => string;

/** Default packs by base language. A language without a pack falls back to English. Add more languages with `registerStringPack` (additive). */
const PACKS: Record<string, Record<string, string>> = { en, ar };

export function registerStringPack(lang: string, pack: StringMap): void {
  const base = lang.toLowerCase().split(/[-_]/)[0]!;
  PACKS[base] = { ...(PACKS[base] ?? {}), ...(pack as Record<string, string>) };
}

export function sharedStringKeys(): string[] { return Object.keys(en); }
export function sharedStrings(lang: string): Record<string, string> { return { ...en, ...(PACKS[lang.toLowerCase().split(/[-_]/)[0]!] ?? {}) }; }

/**
 * Override order (later wins): shared pack for the language (English where the language has no entry) < plugin `strings` < provider `strings` < the component's own `strings` prop.
 * Layers are plain maps keyed by the shared keys, so a product overrides one word without touching the rest and never forks a component.
 */
export function createTranslate(lang: string, ...layers: Array<StringMap | undefined>): Translate {
  const base = lang.toLowerCase().split(/[-_]/)[0]!;
  const merged: Record<string, string> = { ...en, ...(PACKS[base] ?? {}) };
  for (const l of layers) if (l) for (const [k, v] of Object.entries(l)) if (typeof v === "string") merged[k] = v;
  return (key, vars) => {
    const raw = merged[key] ?? key;
    return vars ? raw.replace(/\{(\w+)\}/g, (_, n: string) => String(vars[n] ?? `{${n}}`)) : raw;
  };
}

// Opt-in French and Spanish packs and their review manifest (W220). NOT in the default PACKS: a consumer opts in with `optInLocale`.
export { optInLocale, optInLocales, optInPack, reviewManifest, reviewStatusOf, shippablePack, type ReviewEntry, type ReviewStatus } from "./review";
