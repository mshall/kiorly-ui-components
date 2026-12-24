import manifest from "./review-status.json";
import { en } from "./packs";
import { fr } from "./packs-fr";
import { es } from "./packs-es";
import { registerStringPack, type StringMap } from "./index";

/** Machine-readable review state of the opt-in locale packs (same data as `@kiorly/ui-components/review-status.json`). */
export type ReviewStatus = "UNREVIEWED" | "APPROVED";
export type ReviewEntry = {
  locale: string;
  group: string;
  status: ReviewStatus;
  reviewer: string;
  gated: boolean;
  translation: "MACHINE_DRAFT" | "EN_FALLBACK";
  keys: string[];
  gatedReason?: string;
  requiredReviewers?: string[];
};
export const reviewManifest = manifest as unknown as { schema: number; description: string; entries: ReviewEntry[] };

const OPT_IN_PACKS: Record<string, Record<string, string>> = { fr, es };
/** Languages that have an opt-in pack and a review manifest. */
export function optInLocales(): string[] { return Object.keys(OPT_IN_PACKS); }
/** Full opt-in pack (every en key; GATED keys carry the English text). Not registered by default. */
export function optInPack(lang: string): Record<string, string> | undefined {
  const p = OPT_IN_PACKS[lang.toLowerCase().split(/[-_]/)[0]!];
  return p ? { ...p } : undefined;
}
/** Review state of one key; unknown language or key returns undefined. */
export function reviewStatusOf(lang: string, key: string): ReviewEntry | undefined {
  const base = lang.toLowerCase().split(/[-_]/)[0]!;
  return reviewManifest.entries.find((e) => e.locale === base && e.keys.includes(key));
}
/**
 * The keys a consumer may show to users. GATED keys are never included; UNREVIEWED keys only with `allowUnreviewed: true`
 * (the consumer records who accepted the risk). Returns {} for a language without an opt-in pack.
 */
export function shippablePack(lang: string, opts: { allowUnreviewed?: boolean } = {}): StringMap {
  const base = lang.toLowerCase().split(/[-_]/)[0]!;
  const pack = OPT_IN_PACKS[base];
  const out: Record<string, string> = {};
  if (!pack) return out;
  for (const e of reviewManifest.entries) {
    if (e.locale !== base || e.gated) continue;
    if (e.status !== "APPROVED" && !opts.allowUnreviewed) continue;
    for (const k of e.keys) if (pack[k] !== undefined && pack[k] !== (en as Record<string, string>)[k]) out[k] = pack[k]!;
  }
  return out;
}
/** Opt in: registers `shippablePack(lang, opts)`. Returns the number of keys registered. Does nothing (0) for a language without a pack. */
export function optInLocale(lang: string, opts: { allowUnreviewed?: boolean } = {}): number {
  const p = shippablePack(lang, opts);
  registerStringPack(lang, p);
  return Object.keys(p).length;
}
