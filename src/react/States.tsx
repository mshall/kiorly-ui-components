import { forwardRef, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { cx } from "../core";
import { useMergedProps, useStrings } from "./provider";

type Heading = 1 | 2 | 3 | 4 | 5 | 6;

interface PanelBase extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Defaults to the shared wording for the state (empty or error) in the active language. */
  title?: ReactNode;
  description?: ReactNode;
  /** Slot: illustration or icon. Decorative by default (`aria-hidden`). */
  icon?: ReactNode;
  /** Slot: the next step (a Button, a link). */
  action?: ReactNode;
  /** Semantic heading level of the title (default 2). */
  headingLevel?: Heading;
  classNames?: { root?: string; icon?: string; title?: string; description?: string; action?: string; detail?: string };
}

function Panel({ kind, title, description, icon, action, headingLevel = 2, classNames, className, role, detail, ...rest }: PanelBase & { kind: "empty" | "error"; detail?: ReactNode }, ref: Ref<HTMLDivElement>) {
  const H = `h${headingLevel}` as "h2";
  return (
    <div ref={ref} role={role} className={cx("kui-state", classNames?.root, className)} data-kind={kind} {...rest}>
      {icon ? <div className={cx("kui-state__icon", classNames?.icon)} aria-hidden="true">{icon}</div> : null}
      <H className={cx("kui-state__title", classNames?.title)}>{title}</H>
      {description ? <p className={cx("kui-state__description", classNames?.description)}>{description}</p> : null}
      {detail ? <p className={cx("kui-state__detail", classNames?.detail)}>{detail}</p> : null}
      {action ? <div className={cx("kui-state__action", classNames?.action)}>{action}</div> : null}
    </div>
  );
}

export type EmptyStateProps = PanelBase;
export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(function EmptyState(raw, ref) {
  const t = useStrings();
  const p = useMergedProps("EmptyState", raw);
  return Panel({ ...p, title: p.title ?? t("states.emptyTitle"), kind: "empty" }, ref);
});

export interface ErrorStateProps extends PanelBase {
  /** Technical detail for support (request id, code). Rendered small and selectable; never a stack trace. */
  detail?: ReactNode;
}
/** `role="alert"`: announced immediately. Use for a failure the user must notice. */
export const ErrorState = forwardRef<HTMLDivElement, ErrorStateProps>(function ErrorState(raw, ref) {
  const t = useStrings();
  const p = useMergedProps("ErrorState", raw);
  return Panel({ ...p, title: p.title ?? t("states.errorTitle"), description: p.description ?? t("states.errorHint"), kind: "error", role: "alert" }, ref);
});

export interface LoadingStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Visible text; defaults to the shared "Loading..." wording. A spinner with no words is not accessible. */
  label?: ReactNode;
  /** Replace the indicator. */
  indicator?: ReactNode;
  inline?: boolean;
  classNames?: { root?: string; indicator?: string; label?: string };
}
/** `role="status"` with polite announcement. Respects reduced motion through the tokens (durations collapse to 0). */
export const LoadingState = forwardRef<HTMLDivElement, LoadingStateProps>(function LoadingState(raw, ref) {
  const t = useStrings();
  const { label = t("states.loading"), indicator, inline, classNames, className, ...rest } = useMergedProps("LoadingState", raw);
  return (
    <div ref={ref} role="status" aria-live="polite" className={cx("kui-loading", classNames?.root, className)} data-inline={inline ? "" : undefined} {...rest}>
      <span className={cx("kui-loading__indicator", classNames?.indicator)} aria-hidden="true">{indicator ?? <span className="kui-spinner" />}</span>
      <span className={cx("kui-loading__label", classNames?.label)}>{label}</span>
    </div>
  );
});

/** Decorative placeholder block. Always `aria-hidden`; pair with a `LoadingState` (or `aria-busy` on the container) so the wait is announced once. */
export function Skeleton({ className, style, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span aria-hidden="true" className={cx("kui-skeleton", className)} style={style} {...rest} />;
}
