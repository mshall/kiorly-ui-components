import { useEffect, useRef, useSyncExternalStore } from "react";
import { cx } from "../core";
import { defaultToastStore, type Toast, type ToastStore } from "../toast/store";
import { useMergedProps, useStrings } from "./provider";

export interface ToasterProps {
  store?: ToastStore;
  /** Accessible name of the region. Defaults to the shared "Notifications" wording. */
  label?: string;
  /** Logical corner: toasts stack at the end of the line (right in LTR, left in RTL) by default. */
  placement?: "start" | "center" | "end";
  className?: string;
}

function Item({ toast, store, dismissLabel }: { toast: Toast; store: ToastStore; dismissLabel: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const left = useRef(toast.duration);
  const startedAt = useRef(0);
  const run = () => {
    if (toast.duration === 0) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => store.dismiss(toast.id), left.current);
  };
  const pause = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; left.current = Math.max(1000, left.current - (Date.now() - startedAt.current)); }
  };
  useEffect(() => { left.current = toast.duration; run(); return () => { if (timer.current) clearTimeout(timer.current); }; /* restart when the toast is replaced */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast]);
  const urgent = toast.tone === "danger";
  return (
    <div
      className="kui-toast"
      data-tone={toast.tone}
      role={urgent ? "alert" : "status"}
      onMouseEnter={pause} onMouseLeave={() => { if (!timer.current) run(); }}
      onFocus={pause} onBlur={() => { if (!timer.current) run(); }}
    >
      <span className="kui-toast__message">{toast.message}</span>
      {toast.action ? <button type="button" className="kui-toast__action" onClick={() => { toast.action!.onClick(); store.dismiss(toast.id); }}>{toast.action.label}</button> : null}
      <button type="button" className="kui-toast__close" aria-label={dismissLabel} onClick={() => store.dismiss(toast.id)}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

/** Mount once near the app root. Pairs with `toast(...)`. Messages are announced by role (status polite, errors alert); timers pause on hover and focus; a visible close button is always present. */
export function Toaster(raw: ToasterProps) {
  const t = useStrings();
  const { store = defaultToastStore, label = t("common.notifications"), placement = "end", className } = useMergedProps("Toaster", raw);
  const items = useSyncExternalStore(store.subscribe, store.getAll, store.getAll);
  return (
    <section aria-label={label} className={cx("kui-toaster", className)} data-placement={placement}>
      <div className="kui-toaster__list">{items.map((x) => <Item key={x.id} toast={x} store={store} dismissLabel={t("common.dismiss")} />)}</div>
    </section>
  );
}
