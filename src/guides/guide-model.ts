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

/** One condition token of a step: `perm:dental.billing.view`, `flag:x`, `state:minor=true`, `!perm:x` (negated), or free text (`kind` "text"). */
export interface GuideConditionAtom {
  /** The token without the leading `!`, value included (`state:minor=true`): the first dictionary key tried. */
  token: string;
  /** Value-less token (`state:minor`): the second dictionary key tried. For free text equal to `token`. */
  base: string;
  kind: string;
  name: string;
  value?: string;
  negated: boolean;
}
/** A term of the condition: all terms must hold (AND); inside a term any alternative may hold (`any(a | b)`). */
export interface GuideConditionTerm { alternatives: GuideConditionAtom[] }

function splitTop(text: string, isSep: (rest: string) => number): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      const n = isSep(text.slice(i));
      if (n > 0) { out.push(text.slice(from, i)); i += n - 1; from = i + 1; }
    }
  }
  out.push(text.slice(from));
  return out.map((x) => x.trim()).filter(Boolean);
}
function atomOf(raw: string): GuideConditionAtom {
  const negated = raw.startsWith("!");
  const token = (negated ? raw.slice(1) : raw).trim();
  const m = /^([a-z][a-z0-9_-]*):(.+)$/i.exec(token);
  if (!m) return { token, base: token, kind: "text", name: token, negated };
  const eq = m[2]!.indexOf("=");
  const name = (eq < 0 ? m[2]! : m[2]!.slice(0, eq)).trim();
  const value = eq < 0 ? undefined : m[2]!.slice(eq + 1).trim();
  return { token, base: `${m[1]!.toLowerCase()}:${name}`, kind: m[1]!.toLowerCase(), name, ...(value !== undefined ? { value } : {}), negated };
}

/** Parses a step condition (`perm:a AND !flag:b AND any(perm:c | perm:d)`) into terms. Text that is not a token list becomes one free-text atom. Pure, no copy. */
export function parseGuideCondition(when: string): GuideConditionTerm[] {
  return splitTop(when, (r) => (/^\s+AND\s+/i.exec(r)?.[0].length ?? 0)).map((t) => {
    const any = /^any\((.*)\)$/i.exec(t);
    return { alternatives: (any ? splitTop(any[1]!, (r) => (r[0] === "|" ? 1 : 0)) : [t]).map(atomOf) };
  });
}

/** Distinct condition tokens (`token`, value included) used by a step condition: for build-time checks that every token has a label. */
export function guideConditionTokens(when: string): string[] {
  return [...new Set(parseGuideCondition(when).flatMap((t) => t.alternatives).filter((a) => a.kind !== "text").map((a) => a.token))];
}

/** Product-supplied wording for step conditions. The library ships none. */
export interface GuideConditionLabels {
  /** Label per token: `perm:dental.billing.view`, `state:minor=true`; a value-less key (`state:minor`) is the fallback for any value. */
  labels: Readonly<Record<string, string>>;
  and: string;
  or: string;
  /** Negation in the product's grammar ("not: X", "sans X"). */
  not: (label: string) => string;
  /** Wording for a token with no label. Default: the raw token, so a missing label is visible and never guessed. */
  unknown?: (atom: GuideConditionAtom) => string;
}

/** The readable condition: tokens replaced by the product's labels, joined with its words. Free-text conditions are returned as written. */
export function describeGuideCondition(when: string, c: GuideConditionLabels): string {
  const label = (a: GuideConditionAtom): string => {
    const found = a.kind === "text" ? a.token : (c.labels[a.token] ?? c.labels[a.base] ?? (c.unknown ? c.unknown(a) : a.token));
    return a.negated ? c.not(found) : found;
  };
  const terms = parseGuideCondition(when);
  return terms
    .map((t) => {
      const text = t.alternatives.map(label).join(` ${c.or} `);
      return t.alternatives.length > 1 && terms.length > 1 ? `(${text})` : text;
    })
    .join(` ${c.and} `);
}

/** Tokens used by the guides' step conditions that `labels` does not cover (neither the full token nor the value-less key). Sorted, distinct. */
export function missingGuideConditionLabels(guides: readonly Guide[], labels: Readonly<Record<string, string>>): string[] {
  const missing = new Set<string>();
  for (const g of guides) for (const b of Object.values(g.locales)) for (const s of b?.steps ?? []) {
    if (!s.when) continue;
    for (const a of parseGuideCondition(s.when).flatMap((t) => t.alternatives)) if (a.kind !== "text" && labels[a.token] === undefined && labels[a.base] === undefined) missing.add(a.token);
  }
  return [...missing].sort();
}
