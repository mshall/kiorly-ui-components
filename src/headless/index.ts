/**
 * Headless primitives: behaviour and accessibility wiring with NO markup of their own and NO styling. Styled components are built on these, and a product
 * with a different look builds its own component on the same primitives instead of forking ours.
 */
import {
  Children, cloneElement, forwardRef, isValidElement, useCallback, useId, useRef, useState, version,
  type HTMLAttributes, type ReactElement, type ReactNode, type Ref,
} from "react";

/* ---------------------------------------------------------------- Slot (asChild) */

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref && typeof ref === "object") (ref as { current: T | null }).current = value;
}

function mergeProps(slotProps: Record<string, unknown>, childProps: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...slotProps, ...childProps };
  for (const key of Object.keys(slotProps)) {
    const a = slotProps[key];
    const b = childProps[key];
    if (/^on[A-Z]/.test(key) && typeof a === "function" && typeof b === "function") {
      merged[key] = (...args: unknown[]) => {
        (b as (...x: unknown[]) => void)(...args);
        const e = args[0] as { defaultPrevented?: boolean } | undefined;
        if (!e?.defaultPrevented) (a as (...x: unknown[]) => void)(...args);
      };
    } else if (key === "className") merged[key] = [a, b].filter(Boolean).join(" ");
    else if (key === "style") merged[key] = { ...(a as object), ...(b as object) };
  }
  return merged;
}

/** Render the single child element with this component's props merged into it (`asChild`). Handlers of both run, child first. */
export const Slot = forwardRef<HTMLElement, HTMLAttributes<HTMLElement> & { children?: ReactNode }>(function Slot({ children, ...props }, ref) {
  const only = Children.only(children);
  if (!isValidElement(only)) return null;
  const child = only as ReactElement<Record<string, unknown>> & { ref?: Ref<HTMLElement> };
  // React 19 passes `ref` as a prop; reading `element.ref` there logs a deprecation warning, so only React 18 uses it.
  const legacy = Number.parseInt(version, 10) < 19;
  const childRef = (child.props.ref as Ref<HTMLElement> | undefined) ?? (legacy ? child.ref : undefined);
  return cloneElement(child, {
    ...mergeProps(props as Record<string, unknown>, child.props),
    ref: (node: HTMLElement | null) => {
      setRef(ref, node);
      setRef(childRef, node);
    },
  });
});

/* ---------------------------------------------------------------- Field wiring */

export interface FieldOptions {
  id?: string;
  /** Visible description under the control. */
  hasDescription?: boolean;
  /** Error text present means invalid. The text itself is rendered by the caller (no built-in copy). */
  hasError?: boolean;
  required?: boolean;
  disabled?: boolean;
}

export interface FieldIds {
  controlId: string;
  labelId: string;
  descriptionId: string;
  errorId: string;
}

export interface FieldProps {
  ids: FieldIds;
  /** Spread on the label element. */
  labelProps: { id: string; htmlFor: string };
  /** Spread on the input / select / textarea. */
  controlProps: {
    id: string;
    "aria-labelledby"?: undefined;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    "aria-required"?: true;
    required?: true;
    disabled?: true;
  };
  descriptionProps: { id: string };
  /** Errors are announced when they appear: `role="alert"`. */
  errorProps: { id: string; role: "alert" };
}

/** Label, description and error wiring with stable, SSR-safe ids. The one place `aria-describedby` and `aria-invalid` are decided. */
export function useField(o: FieldOptions = {}): FieldProps {
  const auto = useId();
  const base = o.id ?? `kui-${auto.replace(/:/g, "")}`;
  const ids: FieldIds = { controlId: base, labelId: `${base}-label`, descriptionId: `${base}-desc`, errorId: `${base}-err` };
  const described = [o.hasDescription ? ids.descriptionId : "", o.hasError ? ids.errorId : ""].filter(Boolean).join(" ");
  return {
    ids,
    labelProps: { id: ids.labelId, htmlFor: ids.controlId },
    controlProps: {
      id: ids.controlId,
      ...(described ? { "aria-describedby": described } : {}),
      ...(o.hasError ? { "aria-invalid": true as const } : {}),
      ...(o.required ? { "aria-required": true as const, required: true as const } : {}),
      ...(o.disabled ? { disabled: true as const } : {}),
    },
    descriptionProps: { id: ids.descriptionId },
    errorProps: { id: ids.errorId, role: "alert" },
  };
}

/* ---------------------------------------------------------------- Controlled / uncontrolled state */

export function useControllableState<T>(o: { value?: T; defaultValue: T; onChange?: (next: T) => void }): [T, (next: T) => void] {
  const [inner, setInner] = useState<T>(o.defaultValue);
  const controlled = o.value !== undefined;
  const onChange = useRef(o.onChange);
  onChange.current = o.onChange;
  const set = useCallback((next: T) => {
    if (!controlled) setInner(next);
    onChange.current?.(next);
  }, [controlled]);
  return [controlled ? (o.value as T) : inner, set];
}

/* ---------------------------------------------------------------- File validation (pure) */

export type FileRejectReason = "tooLarge" | "wrongType" | "tooMany";
export interface FileRules { accept?: string; maxSizeBytes?: number; maxFiles?: number }
export interface FileLike { name: string; size: number; type: string }

/** `accept` follows the HTML attribute: `.pdf,image/*,image/png`. Matching is by extension or MIME type; an empty `accept` accepts anything. */
export function matchesAccept(file: FileLike, accept?: string): boolean {
  const rules = (accept ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (rules.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((r) => (r.startsWith(".") ? name.endsWith(r) : r.endsWith("/*") ? type.startsWith(r.slice(0, -1)) : type === r));
}

/**
 * Split a selection into accepted and rejected files. Pure and synchronous: it looks only at name, size and declared type, never at content, and never
 * creates previews. `existing` counts toward `maxFiles`. Content checks (magic bytes, malware scan) are the product's server-side job.
 */
export function validateFiles<F extends FileLike>(incoming: readonly F[], rules: FileRules = {}, existing = 0): { accepted: F[]; rejected: Array<{ file: F; reason: FileRejectReason }> } {
  const accepted: F[] = [];
  const rejected: Array<{ file: F; reason: FileRejectReason }> = [];
  for (const file of incoming) {
    if (!matchesAccept(file, rules.accept)) rejected.push({ file, reason: "wrongType" });
    else if (rules.maxSizeBytes !== undefined && file.size > rules.maxSizeBytes) rejected.push({ file, reason: "tooLarge" });
    else if (rules.maxFiles !== undefined && existing + accepted.length >= rules.maxFiles) rejected.push({ file, reason: "tooMany" });
    else accepted.push(file);
  }
  return { accepted, rejected };
}

/* ---------------------------------------------------------------- Roving focus (pure) */

export interface RovingOptions {
  /** `horizontal` uses the inline arrows (reversed when `rtl`), `vertical` uses Up and Down. */
  orientation?: "horizontal" | "vertical";
  rtl?: boolean;
  /** Wrap from the last item to the first and back. Default true. */
  loop?: boolean;
}

/**
 * Where does focus go for this key? `current` is the focused index, `disabled[i]` marks items to skip. Returns the target index, or `null` when the key is not
 * a navigation key for this orientation or nothing is enabled. Pure: no DOM, so a custom widget (tabs, toolbar, listbox) reuses it and it is unit tested.
 */
export function getRovingTarget(key: string, current: number, disabled: readonly boolean[], o: RovingOptions = {}): number | null {
  const { orientation = "horizontal", rtl = false, loop = true } = o;
  const n = disabled.length;
  const enabled = (i: number) => i >= 0 && i < n && !disabled[i];
  const first = () => { for (let i = 0; i < n; i++) if (enabled(i)) return i; return null; };
  const last = () => { for (let i = n - 1; i >= 0; i--) if (enabled(i)) return i; return null; };
  if (key === "Home") return first();
  if (key === "End") return last();
  const next = orientation === "vertical" ? "ArrowDown" : rtl ? "ArrowLeft" : "ArrowRight";
  const prev = orientation === "vertical" ? "ArrowUp" : rtl ? "ArrowRight" : "ArrowLeft";
  const step = key === next ? 1 : key === prev ? -1 : 0;
  if (!step) return null;
  for (let k = 1; k <= n; k++) {
    let i = current + step * k;
    if (!loop && (i < 0 || i >= n)) return null;
    i = ((i % n) + n) % n;
    if (enabled(i)) return i;
  }
  return null;
}

/* ---------------------------------------------------------------- Sorting (pure) */

export type SortDirection = "ascending" | "descending";
export type SortValue = string | number | boolean | Date | null | undefined;

/**
 * Compare two cell values. Empty values (`null`, `undefined`, empty string) sort last in BOTH directions, numbers and dates compare by value, text compares with
 * `Intl.Collator` (locale aware, numeric aware: "item 2" before "item 10", accents folded). Mixed types fall back to text.
 */
export function compareSortValues(a: SortValue, b: SortValue, locale?: string): number {
  const empty = (v: SortValue) => v === null || v === undefined || v === "";
  if (empty(a) || empty(b)) return empty(a) ? (empty(b) ? 0 : 1) : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return new Intl.Collator(locale, { numeric: true, sensitivity: "base" }).compare(String(a), String(b));
}

/** A new array sorted by `getValue`, stable (equal rows keep their order), empty values last in both directions. The input is never mutated. */
export function sortRows<T>(rows: readonly T[], getValue: (row: T) => SortValue, direction: SortDirection, locale?: string): T[] {
  const sign = direction === "descending" ? -1 : 1;
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const empty = (v: SortValue) => v === null || v === undefined || v === "";
  return rows
    .map((row, index) => ({ row, index, v: getValue(row) }))
    .sort((x, y) => {
      if (empty(x.v) || empty(y.v)) return empty(x.v) ? (empty(y.v) ? x.index - y.index : 1) : -1;
      let c: number;
      if (typeof x.v === "number" && typeof y.v === "number") c = x.v - y.v;
      else if (x.v instanceof Date && y.v instanceof Date) c = x.v.getTime() - y.v.getTime();
      else if (typeof x.v === "boolean" && typeof y.v === "boolean") c = Number(x.v) - Number(y.v);
      else c = collator.compare(String(x.v), String(y.v));
      return c === 0 ? x.index - y.index : c * sign;
    })
    .map((x) => x.row);
}
