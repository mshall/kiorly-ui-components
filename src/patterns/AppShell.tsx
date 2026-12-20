import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../core";
import { useMergedProps, useStrings } from "../react/provider";

export interface AppShellProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** The first focusable element, jumps past navigation. Defaults to the shared wording. */
  skipLabel?: string;
  /** Names the navigation landmark. Defaults to the shared wording. */
  railLabel?: string;
  /** Slot: the navigation (links, groups). Rendered inside `<aside><nav>`. */
  rail: ReactNode;
  /** Slot: top bar content (title, search, user menu). */
  header?: ReactNode;
  /** `collapsed` shrinks the rail to icons from the large breakpoint. The product owns and persists the state (see `useRail` in `/shell`). */
  railState?: "collapsed" | "expanded";
  /** Id of the main landmark (the skip link target). */
  mainId?: string;
  classNames?: { root?: string; skip?: string; header?: string; rail?: string; main?: string };
  children: ReactNode;
}

/** Application frame: skip link, header, collapsible navigation rail, main. Logical layout (the rail is on the start edge in both directions), one `<main>`, named landmarks. */
export function AppShell(raw: AppShellProps) {
  const t = useStrings();
  const { skipLabel = t("common.skipToContent"), railLabel = t("common.mainNavigation"), rail, header, railState = "expanded", mainId = "kui-main", classNames, className, children, ...rest } = useMergedProps("AppShell", raw);
  return (
    <div className={cx("kui-shell", classNames?.root, className)} data-rail={railState} {...rest}>
      <a className={cx("kui-shell__skip", classNames?.skip)} href={`#${mainId}`}>{skipLabel}</a>
      {header ? <header className={cx("kui-shell__header", classNames?.header)}>{header}</header> : null}
      <aside className={cx("kui-shell__rail", classNames?.rail)}><nav aria-label={railLabel}>{rail}</nav></aside>
      <main id={mainId} tabIndex={-1} className={cx("kui-shell__main", classNames?.main)}>{children}</main>
    </div>
  );
}
