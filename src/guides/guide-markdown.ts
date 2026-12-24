import type { Guide, GuideLocale, GuideLocaleBlock, GuideStep } from "./guide-model";
import { GUIDE_LOCALES } from "./guide-model";

/**
 * Markdown guide articles (YAML front matter + numbered "Steps" section) to the viewer model. Framework-free, build-time friendly
 * (feed it raw file text from `import.meta.glob(..., { query: "?raw" })` or a Metro asset); no copy, no network, no HTML is produced.
 * Supported front matter: `guideId`, `locale`, `persona` or `personas: [a, b]`, `deepLink` or `route`, `status` or `reviewStatus` (string or `[a, b]`), `module` or `area` or `product`.
 */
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
const CONDITION = /\s*_\(applies when:\s*(.+?)\)_\s*$/;

/** The numbered list of the steps section: the "4." heading, else a heading named Steps, else the first section with 2+ numbered items. */
function extractSteps(body: string): GuideStep[] {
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
    let text = m[2]!.trim();
    const c = CONDITION.exec(text);
    let when: string | undefined;
    if (c) { when = c[1]!.replace(/`/g, ""); text = text.replace(CONDITION, "").trim(); }
    return { id: `s${m[1]}`, text, ...(when ? { when } : {}) };
  });
}

/** Parses one article; returns null when it has no `guideId` or `locale` in the supported list, or no steps. */
export function parseGuideMarkdown(markdown: string): ParsedGuideArticle | null {
  const { data, body } = splitFrontMatter(markdown);
  const guideId = data.guideId ? scalar(data.guideId) : "";
  const locale = (data.locale ? scalar(data.locale) : "") as GuideLocale;
  if (!guideId || !GUIDE_LOCALES.includes(locale)) return null;
  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? guideId;
  const steps = extractSteps(body);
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
export function mergeGuideArticles(articles: ReadonlyArray<ParsedGuideArticle | null | undefined>): Guide[] {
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
      deepLink: ordered.find((a) => a.deepLink)?.deepLink,
      locales,
    });
  }
  return out.sort((a, b) => a.guideId.localeCompare(b.guideId));
}

/** One call for a build step: raw markdown texts in, guides out. */
export function guidesFromMarkdown(texts: readonly string[]): Guide[] {
  return mergeGuideArticles(texts.map(parseGuideMarkdown));
}
