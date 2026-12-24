/**
 * Step-by-step guide viewer model (framework-free, no copy, no network).
 * Moved here from the Clinic Help Centre (KFB_VISUAL_GUIDES) so every product consumes one implementation.
 * Roles, locales and deep-link rendering are the product's: pass personas, a locale list and a link renderer.
 */
export type GuideLocale = "ar" | "en" | "fr" | "es";
export const GUIDE_LOCALES: readonly GuideLocale[] = ["ar", "en", "fr", "es"];

export interface GuideStep { id: string; text: string; shot?: string | null; /** Condition text for a step that applies only in some situations (permission, switch, state). */ when?: string }
export interface GuideLocaleBlock { title: string; status: string; needsNativeReview?: boolean; steps: GuideStep[] }
export interface Guide {
  guideId: string;
  module: string;
  personas: string[];
  /** In-app route. Only a single leading slash is accepted (see `safeDeepLink`). */
  deepLink?: string;
  gates?: Array<{ type: string; key?: string }>;
  locales: Partial<Record<GuideLocale, GuideLocaleBlock>>;
}

/** Maps a language tag (`ar-EG`, `fr`) to a supported locale; anything else is English. `supported` lets a product narrow the list. */
export function toGuideLocale(language: string | undefined, supported: readonly GuideLocale[] = GUIDE_LOCALES): GuideLocale {
  const base = (language ?? "en").slice(0, 2).toLowerCase();
  return (supported as readonly string[]).includes(base) ? (base as GuideLocale) : "en";
}

export function isRtlGuideLocale(locale: GuideLocale): boolean {
  return locale === "ar";
}

/**
 * Guides whose personas intersect `allowedPersonas`; `null` = every guide (admins), `[]` = none. Sorted by `guideId`.
 * The role-to-persona map belongs to the product; this only filters.
 */
export function guidesForPersonas(guides: readonly Guide[], allowedPersonas: readonly string[] | null | undefined): Guide[] {
  const list = allowedPersonas == null ? [...guides] : guides.filter((g) => g.personas.some((p) => allowedPersonas.includes(p)));
  return list.sort((a, b) => a.guideId.localeCompare(b.guideId));
}

/** Locale block with English fallback; `usedLocale !== locale` tells the UI to label the fallback. */
export function guideBlockFor(guide: Guide, locale: GuideLocale): { block: GuideLocaleBlock; usedLocale: GuideLocale } | null {
  const own = guide.locales[locale];
  if (own) return { block: own, usedLocale: locale };
  const en = guide.locales.en;
  return en ? { block: en, usedLocale: "en" } : null;
}

/** Case-insensitive match on title, module and step text, in the chosen locale (with English fallback). */
export function searchGuides(guides: readonly Guide[], query: string, locale: GuideLocale): Guide[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...guides];
  return guides.filter((g) => {
    const b = guideBlockFor(g, locale)?.block;
    if (!b) return false;
    return [b.title, g.module, ...b.steps.map((s) => s.text)].some((x) => x.toLowerCase().includes(q));
  });
}

/** In-app links only: a single leading slash, no scheme, no protocol-relative host, no backslash. */
export function safeDeepLink(link: string | undefined): string | null {
  if (!link || !link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return null;
  return link;
}

export interface InlineSegment { text: string; bold: boolean }
/** Splits `**bold**` markers into segments. No HTML is ever produced or injected. */
export function inlineSegments(text: string): InlineSegment[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((p) => p.length > 0)
    .map((p) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
}

export function isGuideUnreviewed(block: GuideLocaleBlock): boolean {
  return block.status !== "REVIEWED" && block.status !== "NATIVE_REVIEWED";
}
