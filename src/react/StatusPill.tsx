import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "../core";
import type { Tone } from "../extensions";
import { Slot } from "../headless";
import { useKiorlyUI, useMergedProps, useStrings } from "./provider";

export interface StatusPillProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Visible text: a status is never colour alone. Omit it when `status` is one of the shared status words (PENDING, CONFIRMED, ...) to get the shared wording in the active language. */
  children?: ReactNode;
  tone?: Tone;
  /** Product status code (e.g. `CONFIRMED`). Resolved to a tone through the registry (`statusTones` of a plugin) when `tone` is not given. */
  status?: string;
  /** Leading dot (default true). Decorative; the text carries the meaning. */
  dot?: boolean;
  /** Announce changes politely (`role="status"`). Use for pills that update live, not for static table cells. */
  live?: boolean;
  /** Render the single child element instead of a `<span>`. */
  asChild?: boolean;
  classNames?: { root?: string; dot?: string; label?: string };
}

export const StatusPill = forwardRef<HTMLSpanElement, StatusPillProps>(function StatusPill(raw, ref) {
  const p = useMergedProps("StatusPill", raw);
  const { registry } = useKiorlyUI();
  const t = useStrings();
  const { children, tone, status, dot = true, live, asChild, classNames, className, ...rest } = p;
  const resolved: Tone = tone ?? registry.tone(status);
  const key = status ? `status.${status.toUpperCase()}` : "";
  const text = children ?? (status ? (t(key as never) !== key ? t(key as never) : status) : null);
  const attrs = {
    ...rest,
    className: cx("kui-pill", classNames?.root, className),
    "data-tone": resolved,
    "data-status": status ? status.toUpperCase() : undefined,
    role: live ? "status" : rest.role,
  };
  if (asChild) return <Slot {...(attrs as object)} ref={ref as never}>{text as never}</Slot>;
  return (
    <span ref={ref} {...attrs}>
      {dot ? <span className={cx("kui-pill__dot", classNames?.dot)} aria-hidden="true" /> : null}
      <span className={cx("kui-pill__label", classNames?.label)}>{text}</span>
    </span>
  );
});
