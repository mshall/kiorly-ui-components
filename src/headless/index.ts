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
