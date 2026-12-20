import { forwardRef, useEffect, useId, useImperativeHandle, useRef, type DialogHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { cx } from "../core";
import { useMergedProps, useStrings } from "./provider";

export type DialogSide = "center" | "start" | "end" | "bottom";

export interface DialogProps extends Omit<DialogHTMLAttributes<HTMLDialogElement>, "open" | "title" | "onClose"> {
  open: boolean;
  /** Called with `false` when the user presses Escape or clicks the backdrop, and when the close button is used. The product owns the state. */
  onOpenChange: (open: boolean) => void;
  /** Required: names the dialog (`aria-labelledby`). Caller-supplied text. */
  title: ReactNode;
  description?: ReactNode;
  /** Slot: buttons row. */
  footer?: ReactNode;
  /** Accessible name of the close button. Defaults to the shared "Close" wording. Pass `null` to render no close button (then provide a button in the footer). */
  closeLabel?: string | null;
  /** `center` dialog, or a panel anchored to the logical `start` / `end` edge or the `bottom` (Sheet). */
  side?: DialogSide;
  /** Backdrop click and Escape close the dialog (default true). Set false for a step the user must finish. */
  dismissible?: boolean;
  classNames?: { root?: string; header?: string; title?: string; description?: string; body?: string; footer?: string; close?: string };
}

/**
 * Modal dialog on the native `<dialog>` element: the browser provides the focus trap, inert page behind it, Escape and focus return to the opener,
 * so there is no hand-rolled focus code to get wrong. Renders on the server closed. Layout uses logical properties (start/end flips in RTL).
 */
export const Dialog = forwardRef<HTMLDialogElement, DialogProps>(function Dialog(raw, ref) {
  const p = useMergedProps("Dialog", raw);
  const t = useStrings();
  const { open, onOpenChange, title, description, footer, closeLabel = t("common.close"), side = "center", dismissible = true, classNames, className, children, onClick, ...rest } = p;
  const el = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => el.current as HTMLDialogElement);
  const uid = useId().replace(/:/g, "");
  const titleId = `kui-dlg-${uid}-t`;
  const descId = `kui-dlg-${uid}-d`;

  useEffect(() => {
    const d = el.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    } else if (!open && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
  }, [open]);

  const onCancel = (e: { preventDefault: () => void }) => {
    e.preventDefault(); // the product owns `open`; the native element is closed by the effect above
    if (dismissible) onOpenChange(false);
  };
  const handleClick = (e: MouseEvent<HTMLDialogElement>) => {
    onClick?.(e);
    if (dismissible && e.target === e.currentTarget) onOpenChange(false); // the backdrop is the dialog box itself
  };

  return (
    <dialog
      ref={el}
      className={cx("kui-dialog", classNames?.root, className)}
      data-side={side}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={onCancel}
      onClose={() => { if (open) onOpenChange(false); }}
      onClick={handleClick}
      {...rest}
    >
      <div className="kui-dialog__panel">
        <div className={cx("kui-dialog__header", classNames?.header)}>
          <h2 id={titleId} className={cx("kui-dialog__title", classNames?.title)}>{title}</h2>
          {closeLabel ? (
            <button type="button" className={cx("kui-dialog__close", classNames?.close)} aria-label={closeLabel} onClick={() => onOpenChange(false)}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          ) : null}
        </div>
        {description ? <p id={descId} className={cx("kui-dialog__description", classNames?.description)}>{description}</p> : null}
        <div className={cx("kui-dialog__body", classNames?.body)}>{children}</div>
        {footer ? <div className={cx("kui-dialog__footer", classNames?.footer)}>{footer}</div> : null}
      </div>
    </dialog>
  );
});

export type SheetProps = Omit<DialogProps, "side"> & { side?: Exclude<DialogSide, "center"> };

/** A Dialog anchored to the end edge (right in LTR, left in RTL) by default; `side="bottom"` for mobile sheets. */
export const Sheet = forwardRef<HTMLDialogElement, SheetProps>(function Sheet({ side = "end", ...p }, ref) {
  return <Dialog ref={ref} side={side} {...p} />;
});
