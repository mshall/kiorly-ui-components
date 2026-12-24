import type { Guide, GuideLocale, GuideLocaleBlock, GuideStep } from "./guide-model";
import { GUIDE_LOCALES, safeDeepLink } from "./guide-model";

/**
 * Markdown guide articles (YAML front matter + numbered "Steps" section) to the viewer model. Framework-free, build-time friendly
 * (feed it raw file text from `import.meta.glob(..., { query: "?raw" })` or a Metro asset); no copy, no network, no HTML is produced.
 * Supported front matter: `guideId`, `locale`, `persona` or `personas: [a, b]`, `deepLink` or `route`, `status` or `reviewStatus` (string or `[a, b]`), `module` or `area` or `product`.
 */
export interface GuideMarkdownOptions {
  /**
   * Extra words that introduce a step condition when the condition is NOT in backticks, e.g. `_(only if: the patient is a minor)_`.
   * Added to the built-in authoring markers (English, Arabic, French, Spanish). A condition written in backticks (`_(<any words>: \`perm:x\`)_`) is recognised under any marker.
   */
  conditionMarkers?: readonly string[];
  /** Treat every trailing `_( ... )_` of a step as its condition (authoring styles that carry the condition as bare prose). Default: off. */
  bareConditions?: boolean;
  /**
   * Fallback in-app routes by `guideId` for articles without `deepLink`/`route` front matter. Build-time data supplied by the product: nothing is ever derived or invented.
   * Front matter wins; every route still has to pass `safeDeepLink`.
   */
  routes?: Readonly<Record<string, string>>;
}

export interface ParsedGuideArticle {
  guideId: string;
  locale: GuideLocale;
  personas: string[];
  module: string;
  deepLink?: string;
  status: string;
  needsNativeReview: boolean;
  title: string;
  steps: GuideStep[];
}

function scalar(v: string): string {
  const t = v.trim();
  return (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) ? t.slice(1, -1) : t;
}
function list(v: string): string[] {
  const t = v.trim();
  const inner = t.startsWith("[") && t.endsWith("]") ? t.slice(1, -1) : t;
  return inner.split(",").map(scalar).filter(Boolean);
}

/** Front matter between the first two `---` lines as flat key/value text (no nesting), plus the remaining body. */
export function splitFrontMatter(markdown: string): { data: Record<string, string>; body: string } {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") return { data: {}, body: lines.join("\n") };
  const end = lines.indexOf("---", 1);
  if (end < 0) return { data: {}, body: lines.join("\n") };
  const data: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const m = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (m) data[m[1]!] = m[2]!;
  }
  return { data, body: lines.slice(end + 1).join("\n") };
}

const STEP_HEADING = /^\s*(4\.|[^\s]*\s*(steps|الخطوات|étapes|pasos)\b)/i;
/** The last `_( ... )_` of a step line (no nested `_(`). */
const TRAILING = /\s*_\(((?:(?!_\().)+)\)_\s*$/;
/** Authoring markers of the KFB article generators (syntax, not UI copy): English, Arabic, French, Spanish. */
const BUILT_IN_MARKERS = ["applies when", "applies if", "ينطبق عندما", "ينطبق إذا", "s'applique si", "s'applique quand", "se aplica si", "se aplica cuando"];
const normMarker = (m: string) => m.normalize("NFC").replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

/** The condition of a step line, or null. Accepts `_(<marker>: cond)_`; a backticked cond is accepted under any marker, so a language the parser has not seen still works. */
function conditionOf(text: string, opts: GuideMarkdownOptions | undefined): { text: string; when: string } | null {
  const t = TRAILING.exec(text);
  if (!t) return null;
  const inner = t[1]!.trim();
  const labelled = /^([^:`()]{1,60}):\s*(.+)$/.exec(inner);
  if (labelled) {
    const rest = labelled[2]!.trim();
    const markers = new Set([...BUILT_IN_MARKERS, ...(opts?.conditionMarkers ?? [])].map(normMarker));
    if (/^`[^`]+`$/.test(rest) || markers.has(normMarker(labelled[1]!))) return { text: text.slice(0, t.index).trim(), when: rest.replace(/`/g, "") };
  }
  return opts?.bareConditions && inner ? { text: text.slice(0, t.index).trim(), when: inner.replace(/`/g, "") } : null;
}

/** The numbered list of the steps section: the "4." heading, else a heading named Steps, else the first section with 2+ numbered items. */
function extractSteps(body: string, opts?: GuideMarkdownOptions): GuideStep[] {
  const sections: Array<{ heading: string; lines: string[] }> = [{ heading: "", lines: [] }];
  for (const line of body.split("\n")) {
    if (line.startsWith("## ")) sections.push({ heading: line.slice(3).trim(), lines: [] });
    else sections[sections.length - 1]!.lines.push(line);
  }
  const items = (lines: string[]) => lines.map((l) => /^\s*(\d+)\.\s+(.+)$/.exec(l)).filter((m): m is RegExpExecArray => Boolean(m));
  const pick =
    sections.find((s) => s.heading && /^4\./.test(s.heading) && items(s.lines).length > 0) ??
    sections.find((s) => s.heading && STEP_HEADING.test(s.heading) && items(s.lines).length > 0) ??
    sections.find((s) => items(s.lines).length >= 2);
  if (!pick) return [];
  return items(pick.lines).map((m) => {
    const raw = m[2]!.trim();
    const c = conditionOf(raw, opts);
    return { id: `s${m[1]}`, text: c ? c.text : raw, ...(c ? { when: c.when } : {}) };
  });
}

/** Parses one article; returns null when it has no `guideId` or `locale` in the supported list, or no steps. */
export function parseGuideMarkdown(markdown: string, options?: GuideMarkdownOptions): ParsedGuideArticle | null {
  const { data, body } = splitFrontMatter(markdown);
  const guideId = data.guideId ? scalar(data.guideId) : "";
  const locale = (data.locale ? scalar(data.locale) : "") as GuideLocale;
  if (!guideId || !GUIDE_LOCALES.includes(locale)) return null;
  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? guideId;
  const steps = extractSteps(body, options);
  if (steps.length === 0) return null;
  const personas = data.personas ? list(data.personas) : data.persona ? [scalar(data.persona)] : [];
  const statuses = list(data.status ?? data.reviewStatus ?? "UNREVIEWED");
  const link = data.deepLink ?? data.route;
  return {
    guideId, locale, personas, title, steps,
    module: scalar(data.module ?? data.area ?? data.product ?? ""),
    deepLink: link ? scalar(link) : undefined,
    status: statuses.find((s) => s !== "NEEDS_NATIVE_REVIEW") ?? "UNREVIEWED",
    needsNativeReview: statuses.includes("NEEDS_NATIVE_REVIEW"),
  };
}

/** Merges parsed per-locale articles into guides keyed by `guideId` (personas, module and deep link come from the first article that has them, English preferred). */
export function mergeGuideArticles(articles: ReadonlyArray<ParsedGuideArticle | null | undefined>, options?: Pick<GuideMarkdownOptions, "routes">): Guide[] {
  const byId = new Map<string, ParsedGuideArticle[]>();
  for (const a of articles) if (a) byId.set(a.guideId, [...(byId.get(a.guideId) ?? []), a]);
  const out: Guide[] = [];
  for (const [guideId, list] of byId) {
    const ordered = [...list].sort((a, b) => Number(b.locale === "en") - Number(a.locale === "en"));
    const locales: Partial<Record<GuideLocale, GuideLocaleBlock>> = {};
    for (const a of ordered) locales[a.locale] = { title: a.title, status: a.status, needsNativeReview: a.needsNativeReview, steps: a.steps };
    out.push({
      guideId,
      module: ordered.find((a) => a.module)?.module ?? "",
      personas: ordered.find((a) => a.personas.length)?.personas ?? [],
      deepLink: ordered.find((a) => a.deepLink)?.deepLink ?? (safeDeepLink(options?.routes?.[guideId]) ?? undefined),
      locales,
    });
  }
  return out.sort((a, b) => a.guideId.localeCompare(b.guideId));
}

/** One call for a build step: raw markdown texts in, guides out. */
export function guidesFromMarkdown(texts: readonly string[], options?: GuideMarkdownOptions): Guide[] {
  return mergeGuideArticles(texts.map((t) => parseGuideMarkdown(t, options)), options);
}
