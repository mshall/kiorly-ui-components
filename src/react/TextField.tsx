import { forwardRef, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "../core";
import { toWesternDigits } from "../i18n";
import { useControllableState, useField } from "../headless";
import { useMergedProps } from "./provider";

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {
  /** Required visible label (caller-supplied). */
  label: ReactNode;
  description?: ReactNode;
  /** Error text. Present means invalid: `aria-invalid`, linked with `aria-describedby`, announced with `role="alert"`. */
  error?: ReactNode;
  /** Text shown next to the label when `required` (e.g. a localised "required" or an asterisk). The control itself carries `required` and `aria-required`. */
  requiredMark?: ReactNode;
  /** Slots inside the control box, before and after the input (icon, unit, button). Logical: "start" is the right side in RTL. */
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
  /** `auto` follows the document. `ltr` keeps numbers, e-mail, codes and URLs left to right inside an RTL page (default for type tel, email, url). */
  direction?: "auto" | "ltr" | "rtl";
  classNames?: { root?: string; label?: string; control?: string; input?: string; description?: string; error?: string };
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(raw, ref) {
  const p = useMergedProps("TextField", raw);
  const {
    label, description, error, requiredMark, startAdornment, endAdornment, direction, classNames, className,
    id, required, disabled, type = "text", ...input
  } = p;
  const field = useField({ id, hasDescription: description != null && description !== false, hasError: error != null && error !== false, required, disabled });
  const dir = direction ?? (type === "tel" || type === "email" || type === "url" || type === "number" ? "ltr" : "auto");
  return (
    <div className={cx("kui-field", classNames?.root, className)} data-invalid={error ? "" : undefined} data-disabled={disabled ? "" : undefined}>
      <label className={cx("kui-field__label", classNames?.label)} {...field.labelProps}>
        {label}
        {required && requiredMark ? <span className="kui-field__required">{requiredMark}</span> : null}
      </label>
      <div className={cx("kui-field__control", classNames?.control)}>
        {startAdornment ? <span className="kui-field__adornment" data-edge="start">{startAdornment}</span> : null}
        <input ref={ref} type={type} dir={dir === "auto" ? undefined : dir} data-dir={dir} className={cx("kui-field__input", classNames?.input)} {...field.controlProps} {...input} />
        {endAdornment ? <span className="kui-field__adornment" data-edge="end">{endAdornment}</span> : null}
      </div>
      {description ? <p className={cx("kui-field__description", classNames?.description)} {...field.descriptionProps}>{description}</p> : null}
      {error ? <p className={cx("kui-field__error", classNames?.error)} {...field.errorProps}>{error}</p> : null}
    </div>
  );
});

export interface PhoneFieldProps extends Omit<TextFieldProps, "type" | "direction" | "value" | "defaultValue" | "onChange"> {
  value?: string;
  defaultValue?: string;
  /** Receives the value with Arabic-Indic and Persian digits already converted to 0-9. Format and validation stay with the product. */
  onValueChange?: (value: string) => void;
}

/** A tel input that is always left to right (even on an RTL page), opens the phone keypad and normalises digits to 0-9 as the user types. No country list and no validation: that is product policy. */
export const PhoneField = forwardRef<HTMLInputElement, PhoneFieldProps>(function PhoneField(raw, ref) {
  const { value, defaultValue = "", onValueChange, ...rest } = useMergedProps("PhoneField", raw);
  const [v, set] = useControllableState<string>({ value, defaultValue, onChange: onValueChange });
  const last = useRef(v);
  last.current = v;
  return (
    <TextField
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      direction="ltr"
      {...rest}
      value={v}
      onChange={(e) => set(toWesternDigits(e.target.value))}
    />
  );
});
