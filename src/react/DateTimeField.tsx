import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import type { DateTimeKind } from "../i18n/datetime";
import { useMergedProps, useStrings } from "./provider";
import { TextField } from "./TextField";

export interface DateTimeFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> {
  kind?: DateTimeKind;
  /** Defaults to the shared "Date" / "Time" / "Date and time" wording for the kind. */
  label?: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  requiredMark?: ReactNode;
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
  classNames?: { root?: string; label?: string; control?: string; input?: string; description?: string; error?: string };
}

/**
 * A labelled native date, time or date-time input: the platform picker, keyboard and accessibility, wired like `TextField`. Values are local timezone-free strings:
 * convert with `toInputValue` / `fromInputValue` from `/i18n`. The value is always left to right so numbers never reorder in RTL pages.
 */
export const DateTimeField = forwardRef<HTMLInputElement, DateTimeFieldProps>(function DateTimeField(raw, ref) {
  const t = useStrings();
  const { kind = "date", label, ...rest } = useMergedProps("DateTimeField", raw);
  const fallback = kind === "date" ? t("datetime.date") : kind === "time" ? t("datetime.time") : t("datetime.dateTime");
  return <TextField ref={ref} label={label ?? fallback} {...rest} type={kind} direction="ltr" />;
});
