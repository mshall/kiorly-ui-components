import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx, type Direction } from "../core";
import { useControllableState } from "../headless";
import { useDirection, useMergedProps } from "../react/provider";

export interface Slot { id: string; /** Caller-formatted text (time, locale, timezone, "taken"): the library never formats or translates. */ label: ReactNode; disabled?: boolean }
export interface SlotGroup { id: string; /** Day or period heading, caller-formatted. */ label: ReactNode; slots: Slot[] }

export interface SlotPickerProps {
  /** Accessible name of the whole picker (caller-supplied). */
  label: string;
  groups: SlotGroup[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (id: string | null) => void;
  /** Shown when there are no slots at all (caller-supplied). */
  empty?: ReactNode;
  /** Overrides the document direction for arrow keys. */
  dir?: Direction;
  className?: string;
  classNames?: { root?: string; group?: string; heading?: string; list?: string; slot?: string };
}

/**
 * Pick one time slot. A single-select radio group: one tab stop, arrow keys move and select (reversed in RTL), Home/End jump, disabled slots are skipped.
 * Timezone, calendar and wording are the caller's: pass formatted labels.
 */
export function SlotPicker(raw: SlotPickerProps) {
  const p = useMergedProps("SlotPicker", raw);
  const { label, groups, empty, dir, className, classNames } = p;
  const [value, set] = useControllableState<string | null>({ value: p.value, defaultValue: p.defaultValue ?? null, onChange: p.onValueChange });
  const ctx = useDirection();
  const rtl = (dir ?? ctx ?? (typeof document !== "undefined" ? (document.documentElement.getAttribute("dir") as Direction | null) : null)) === "rtl";
  const root = useRef<HTMLDivElement>(null);
  const flat = groups.flatMap((g) => g.slots);
  const enabled = flat.filter((s) => !s.disabled);
  // roving tab stop: the selected slot if enabled, otherwise the first enabled one
  const tabStop = enabled.find((s) => s.id === value)?.id ?? enabled[0]?.id;

  const move = (from: string, delta: number | "first" | "last") => {
    const i = enabled.findIndex((s) => s.id === from);
    const target = delta === "first" ? enabled[0] : delta === "last" ? enabled[enabled.length - 1] : enabled[(i + delta + enabled.length) % enabled.length];
    if (!target) return;
    set(target.id);
    root.current?.querySelectorAll<HTMLElement>("[data-slot-id]").forEach((n) => { if (n.dataset.slotId === target.id) n.focus(); });
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key === fwd || e.key === "ArrowDown") { e.preventDefault(); move(id, 1); }
    else if (e.key === back || e.key === "ArrowUp") { e.preventDefault(); move(id, -1); }
    else if (e.key === "Home") { e.preventDefault(); move(id, "first"); }
    else if (e.key === "End") { e.preventDefault(); move(id, "last"); }
  };

  if (flat.length === 0) return <div className={cx("kui-slots", classNames?.root, className)} data-empty="">{empty}</div>;
  return (
    <div ref={root} role="radiogroup" aria-label={label} className={cx("kui-slots", classNames?.root, className)}>
      {groups.filter((g) => g.slots.length).map((g) => (
        <div key={g.id} role="presentation" className={cx("kui-slots__group", classNames?.group)}>
          <div className={cx("kui-slots__heading", classNames?.heading)}>{g.label}</div>
          <div role="presentation" className={cx("kui-slots__list", classNames?.list)}>
            {g.slots.map((s) => {
              const on = s.id === value;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-disabled={s.disabled || undefined}
                  disabled={s.disabled}
                  tabIndex={s.id === tabStop ? 0 : -1}
                  data-slot-id={s.id}
                  data-selected={on ? "" : undefined}
                  className={cx("kui-slots__slot", classNames?.slot)}
                  onClick={() => set(on ? null : s.id)}
                  onKeyDown={(e) => onKey(e, s.id)}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
