import { forwardRef, type ReactNode, type SelectHTMLAttributes } from "react";
import { cx } from "../core";
import { useField } from "../headless";
import { useMergedProps } from "./provider";

export interface SelectOption { value: string; label: ReactNode; disabled?: boolean }

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  label: ReactNode;
  options: SelectOption[];
  /** Empty first option (caller-supplied text), e.g. "Choose...". Omit for no empty option. */
  placeholder?: string;
  description?: ReactNode;
  error?: ReactNode;
  requiredMark?: ReactNode;
  classNames?: { root?: string; label?: string; control?: string; select?: string; description?: string; error?: string };
}

/** A labelled native `<select>`: keyboard, screen reader, mobile pickers and RTL come from the platform. Same label / description / error wiring as `TextField`. */
export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(raw, ref) {
  const { label, options, placeholder, description, error, requiredMark, classNames, className, id, required, disabled, ...select } = useMergedProps("SelectField", raw);
  const field = useField({ id, hasDescription: description != null && description !== false, hasError: error != null && error !== false, required, disabled });
  return (
    <div className={cx("kui-field", classNames?.root, className)} data-invalid={error ? "" : undefined} data-disabled={disabled ? "" : undefined}>
      <label className={cx("kui-field__label", classNames?.label)} {...field.labelProps}>
        {label}
        {required && requiredMark ? <span className="kui-field__required">{requiredMark}</span> : null}
      </label>
      <div className={cx("kui-field__control", classNames?.control)}>
        <select ref={ref} className={cx("kui-field__input kui-field__select", classNames?.select)} {...field.controlProps} {...select}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
        </select>
      </div>
      {description ? <p className={cx("kui-field__description", classNames?.description)} {...field.descriptionProps}>{description}</p> : null}
      {error ? <p className={cx("kui-field__error", classNames?.error)} {...field.errorProps}>{error}</p> : null}
    </div>
  );
});
