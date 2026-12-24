import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx, type Direction } from "../core";
import { getRovingTarget, useControllableState } from "../headless";
import { useDirection, useMergedProps } from "./provider";

export interface TabItem {
  /** Stable id, unique in this `Tabs`. Used as the `value`. */
  id: string;
  /** Caller-supplied, already translated tab label. */
  label: ReactNode;
  /** Panel content. Rendered only while the tab is selected, unless `keepMounted`. */
  panel: ReactNode;
  disabled?: boolean;
  /** Slots inside the tab button: a decorative icon (`aria-hidden`) and an end addon such as a count badge (part of the accessible name). */
  startIcon?: ReactNode;
  endAddon?: ReactNode;
}

export interface TabsProps {
  /** Accessible name of the tab list (caller-supplied). */
  label: string;
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  /** `automatic`: moving focus selects (default, for cheap panels). `manual`: arrows move focus, Enter or Space selects (for panels that load data). */
  activation?: "automatic" | "manual";
  /** `vertical` uses Up and Down and sets `aria-orientation`. Default `horizontal`. */
  orientation?: "horizontal" | "vertical";
  /** Keep every panel's content mounted (hidden) so state such as a form draft survives a tab change. Default false. */
  keepMounted?: boolean;
  /** Overrides the document direction for the arrow keys. */
  dir?: Direction;
  className?: string;
  classNames?: { root?: string; list?: string; tab?: string; panel?: string };
}

/**
 * Tabs (WAI-ARIA tabs pattern). `tablist` / `tab` / `tabpanel`, `aria-selected`, `aria-controls`, `aria-labelledby`; one tab stop (roving tabindex);
 * Left and Right (reversed in RTL) or Up and Down (vertical), Home and End; disabled tabs are skipped. Labels and panels are the caller's.
 */
export function Tabs(raw: TabsProps) {
  const p = useMergedProps("Tabs", raw);
  const { label, items, activation = "automatic", orientation = "horizontal", keepMounted = false, dir, className, classNames } = p;
  const base = `kui-${useId().replace(/:/g, "")}`;
  const ctx = useDirection();
  const docDir = typeof document !== "undefined" ? (document.documentElement.getAttribute("dir") as Direction | null) : null;
  const rtl = (dir ?? ctx ?? docDir) === "rtl";
  const firstEnabled = items.find((i) => !i.disabled)?.id ?? items[0]?.id ?? "";
  const [value, set] = useControllableState<string>({ value: p.value, defaultValue: p.defaultValue ?? firstEnabled, onChange: p.onValueChange });
  const list = useRef<HTMLDivElement>(null);
  const selected = items.find((i) => i.id === value && !i.disabled)?.id ?? firstEnabled;

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = getRovingTarget(e.key, index, items.map((i) => !!i.disabled), { orientation, rtl });
    if (target === null) return;
    e.preventDefault();
    const item = items[target]!;
    list.current?.querySelectorAll<HTMLElement>("[data-tab-id]").forEach((n) => { if (n.dataset.tabId === item.id) n.focus(); });
    if (activation === "automatic") set(item.id);
  };

  return (
    <div className={cx("kui-tabs", classNames?.root, className)} data-orientation={orientation} dir={dir}>
      <div ref={list} role="tablist" aria-label={label} aria-orientation={orientation} className={cx("kui-tabs__list", classNames?.list)}>
        {items.map((item, index) => {
          const on = item.id === selected;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${base}-tab-${item.id}`}
              aria-selected={on}
              aria-controls={`${base}-panel-${item.id}`}
              disabled={item.disabled}
              tabIndex={on ? 0 : -1}
              data-tab-id={item.id}
              data-selected={on ? "" : undefined}
              className={cx("kui-tabs__tab", classNames?.tab)}
              onClick={() => set(item.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
            >
              {item.startIcon ? <span className="kui-tabs__icon" aria-hidden="true">{item.startIcon}</span> : null}
              <span className="kui-tabs__label">{item.label}</span>
              {item.endAddon ? <span className="kui-tabs__addon">{item.endAddon}</span> : null}
            </button>
          );
        })}
      </div>
      {items.map((item) => {
        const on = item.id === selected;
        return (
          <div
            key={item.id}
            role="tabpanel"
            id={`${base}-panel-${item.id}`}
            aria-labelledby={`${base}-tab-${item.id}`}
            hidden={!on}
            tabIndex={0}
            className={cx("kui-tabs__panel", classNames?.panel)}
          >
            {on || keepMounted ? item.panel : null}
          </div>
        );
      })}
    </div>
  );
}
