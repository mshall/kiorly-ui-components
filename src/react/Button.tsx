import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { cx, devWarn } from "../core";
import { Slot } from "../headless";
import { useKiorlyUI, useMergedProps, useStrings } from "./provider";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonClassNames {
  root?: string;
  startIcon?: string;
  endIcon?: string;
  label?: string;
  spinner?: string;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Built-in variant or a name registered through a plugin (style it with `.kui-button[data-variant="name"]`). */
  variant?: ButtonVariant | (string & {});
  size?: ButtonSize;
  /** Busy: the button keeps focus, ignores clicks and exposes `aria-busy`. Pass `loadingLabel` so assistive technology hears what is happening. */
  loading?: boolean;
  /** Announced while loading. Defaults to the shared "Loading..." wording in the active language; pass your own for a more specific message. */
  loadingLabel?: string;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  /** Slot: replace the spinner. */
  spinner?: ReactNode;
  /** Per-part class names. */
  classNames?: ButtonClassNames;
  /** Render the single child element instead of a `<button>` (a router link, for example). Icons and loading are not injected in this mode. */
  asChild?: boolean;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(raw, ref) {
  const p = useMergedProps("Button", raw);
  const { registry } = useKiorlyUI();
  const t = useStrings();
  const {
    variant = "primary", size = "md", loading = false, loadingLabel, startIcon, endIcon, spinner, classNames, asChild = false, fullWidth,
    className, children, onClick, type, disabled, ...rest
  } = p;
  const ext = registry.variant("Button", variant);
  const iconOnly = size === "icon";
  devWarn(iconOnly && !rest["aria-label"] && !rest["aria-labelledby"] && !rest.title, "Button size=\"icon\" needs aria-label or aria-labelledby");
  const cls = cx("kui-button", ext?.className, classNames?.root, className);
  const common = {
    ...(ext?.attrs ?? {}),
    ...rest,
    className: cls,
    "data-variant": variant,
    "data-size": size,
    "data-loading": loading ? "" : undefined,
    "data-full-width": fullWidth ? "" : undefined,
    "aria-busy": loading || undefined,
    "aria-disabled": (loading && !disabled) || undefined,
  };
  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    if (loading) { e.preventDefault(); return; }
    onClick?.(e);
  };
  if (asChild) {
    return <Slot {...(common as object)} ref={ref as never} onClick={handle as never}>{children}</Slot>;
  }
  return (
    <button ref={ref} type={type ?? "button"} disabled={disabled} onClick={handle} {...common}>
      {loading ? <span className={cx("kui-button__spinner", classNames?.spinner)} aria-hidden="true">{spinner ?? <span className="kui-spinner" />}</span> : startIcon ? <span className={cx("kui-button__icon", classNames?.startIcon)} aria-hidden="true">{startIcon}</span> : null}
      {children != null && children !== false ? <span className={cx("kui-button__label", classNames?.label)}>{children}</span> : null}
      {endIcon && !loading ? <span className={cx("kui-button__icon", classNames?.endIcon)} aria-hidden="true">{endIcon}</span> : null}
      {loading ? <span className="kui-sr-only" role="status">{loadingLabel ?? t("common.loading")}</span> : null}
    </button>
  );
});
