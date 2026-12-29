import { useMemo, useState, type ReactNode } from "react";
import { cx } from "../core";
import { useMergedProps } from "../react/provider";
import { describeGuideCondition, guideBlockFor, guidesForPersonas, inlineSegments, isGuideUnreviewed, isRtlGuideLocale, safeDeepLink, searchGuides, type Guide, type GuideConditionLabels, type GuideLocale } from "./guide-model";

export interface GuideViewerLabels {
  /** Accessible name of the search box and its placeholder. */
  search: string;
  draft: string;
  /** Optional wording for an unreviewed article in the English source text (status such as SOURCE_AUTHORED): it is not a translation, so "Draft translation" would mislead. Falls back to `draft`. */
  draftSource?: string;
  fallback: string;
  needsFeature: string;
  /** Text of the deep link ("Open this screen"). */
  open: string;
  /** Result count line, caller-formatted (plural rules are the product's). */
  results: (count: number) => string;
  /** Prefix for a step that applies only in some situations (the condition text follows). Without it the condition is not shown. */
  appliesWhen?: string;
  /** Readable wording for the condition tokens (`perm:...`, `flag:...`). Without it the condition text is shown as written in the guide. The product owns the dictionary. */
  conditions?: GuideConditionLabels;
  /** Shown when the search finds nothing. */
  empty?: string;
}

export interface GuideViewerProps {
  guides: readonly Guide[];
  locale: GuideLocale;
  labels: GuideViewerLabels;
  /** Personas the signed-in role may see; `null` or omitted = every guide, `[]` = none (the viewer renders nothing). */
  allowedPersonas?: readonly string[] | null;
  /** Extension point: render the in-app deep link with the product's router. Only links that pass `safeDeepLink` are offered. Default: a plain anchor. */
  renderLink?: (href: string, children: ReactNode, guide: Guide) => ReactNode;
  /** Optional heading and subtitle above the search (caller-supplied). */
  title?: ReactNode;
  subtitle?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  className?: string;
  classNames?: { root?: string; item?: string; steps?: string; badge?: string; link?: string };
}

/**
 * Role-filtered, searchable step-by-step guides. Locale, personas, labels and link rendering come from the product; Arabic is rendered RTL
 * per guide, a missing locale falls back to English with a badge, draft translations are badged, deep links are in-app only.
 */
export function GuideViewer(raw: GuideViewerProps) {
  const p = useMergedProps("GuideViewer", raw);
  const { guides, locale, labels, allowedPersonas, renderLink, title, subtitle, className, classNames } = p;
  const H = `h${p.headingLevel ?? 2}` as "h2" | "h3" | "h4";
  const [query, setQuery] = useState("");
  const mine = useMemo(() => guidesForPersonas(guides, allowedPersonas), [guides, allowedPersonas]);
  const shown = useMemo(() => searchGuides(mine, query, locale), [mine, query, locale]);
  if (mine.length === 0) return null;
  return (
    <section className={cx("kui-guides", classNames?.root, className)} data-testid="kui-guides">
      {title ? <H className="kui-guides__title">{title}</H> : null}
      {subtitle ? <p className="kui-guides__subtitle">{subtitle}</p> : null}
      <input type="search" className="kui-guides__search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={labels.search} aria-label={labels.search} data-testid="kui-guides-search" />
      <p className="kui-guides__count" role="status">{labels.results(shown.length)}</p>
      {shown.length === 0 && labels.empty ? <p className="kui-guides__empty">{labels.empty}</p> : null}
      <div className="kui-guides__list">
        {shown.map((g) => {
          const picked = guideBlockFor(g, locale);
          if (!picked) return null;
          const { block, usedLocale } = picked;
          const href = safeDeepLink(g.deepLink);
          const linkText = labels.open;
          return (
            <details key={g.guideId} className={cx("kui-guides__item", classNames?.item)} data-testid={`kui-guide-${g.guideId}`}>
              <summary className="kui-guides__summary">{block.title}</summary>
              <div dir={isRtlGuideLocale(usedLocale) ? "rtl" : "ltr"} lang={usedLocale} className="kui-guides__body">
                <div className="kui-guides__badges">
                  {isGuideUnreviewed(block) ? <span className={cx("kui-guides__badge", classNames?.badge)} data-kind="draft">{usedLocale === "en" && labels.draftSource ? labels.draftSource : labels.draft}</span> : null}
                  {usedLocale !== locale ? <span className={cx("kui-guides__badge", classNames?.badge)} data-kind="fallback">{labels.fallback}</span> : null}
                  {(g.gates ?? []).length > 0 ? <span className={cx("kui-guides__badge", classNames?.badge)} data-kind="gated">{labels.needsFeature}</span> : null}
                </div>
                <ol className={cx("kui-guides__steps", classNames?.steps)}>
                  {block.steps.map((s) => (
                    <li key={s.id}>
                      {inlineSegments(s.text).map((seg, i) => (seg.bold ? <strong key={i}>{seg.text}</strong> : <span key={i}>{seg.text}</span>))}
                      {s.when && labels.appliesWhen ? <small className="kui-guides__when" dir="auto"> ({labels.appliesWhen}: {labels.conditions ? describeGuideCondition(s.when, labels.conditions) : s.when})</small> : null}
                    </li>
                  ))}
                </ol>
                {href ? (
                  <div className={cx("kui-guides__link", classNames?.link)} data-testid={`kui-guide-open-${g.guideId}`}>
                    {renderLink ? renderLink(href, linkText, g) : <a href={href}>{linkText}</a>}
                  </div>
                ) : null}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
