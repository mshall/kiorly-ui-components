import { forwardRef, useRef, useState, type DragEvent, type ReactNode } from "react";
import { cx } from "../core";
import { useControllableState, useField, validateFiles, type FileRejectReason, type FileRules } from "../headless";
import type { StringMap } from "../strings";
import { useMergedProps, useStrings } from "./provider";

export interface FileFieldProps extends FileRules {
  label: ReactNode;
  description?: ReactNode;
  /** Error from the product (e.g. the server refused the upload). Validation errors from the rules are shown automatically. */
  error?: ReactNode;
  multiple?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  value?: File[];
  defaultValue?: File[];
  onFilesChange?: (files: File[]) => void;
  onReject?: (rejected: Array<{ file: File; reason: FileRejectReason }>) => void;
  /** Wording overrides (keys `file.*`); defaults come from the shared pack. */
  strings?: StringMap;
  /** Slot: replace the "choose a file" line (an icon, product wording). */
  prompt?: ReactNode;
  className?: string;
  classNames?: { root?: string; label?: string; zone?: string; list?: string; item?: string; error?: string };
}

/**
 * Choose or drop files. The control is a real `<input type="file">` (keyboard, screen readers and mobile pickers come from the platform); drag and drop is an addition.
 * Rules (type, size, count) are checked on name, size and declared type only; there are no previews and nothing is read or uploaded here: the product owns upload and server-side checks.
 */
export const FileField = forwardRef<HTMLInputElement, FileFieldProps>(function FileField(raw, ref) {
  const p = useMergedProps("FileField", raw);
  const { label, description, error, multiple, disabled, required, name, id, accept, maxSizeBytes, maxFiles, onReject, strings, prompt, className, classNames } = p;
  const t = useStrings(strings);
  const [files, setFiles] = useControllableState<File[]>({ value: p.value, defaultValue: p.defaultValue ?? [], onChange: p.onFilesChange });
  const [rejects, setRejects] = useState<FileRejectReason[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const hasErr = rejects.length > 0 || (error != null && error !== false);
  const field = useField({ id, hasDescription: description != null && description !== false, hasError: hasErr, required, disabled });

  const take = (list: FileList | File[] | null) => {
    if (!list || disabled) return;
    const incoming = Array.from(list);
    const base = multiple ? files : [];
    const { accepted, rejected } = validateFiles(incoming, { accept, maxSizeBytes, maxFiles: multiple ? maxFiles : 1 }, base.length);
    setRejects([...new Set(rejected.map((r) => r.reason))]);
    if (rejected.length) onReject?.(rejected);
    if (accepted.length) setFiles(multiple ? [...base, ...accepted] : accepted.slice(0, 1));
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); };

  return (
    <div className={cx("kui-field kui-file", classNames?.root, className)} data-invalid={hasErr ? "" : undefined} data-disabled={disabled ? "" : undefined}>
      <label className={cx("kui-field__label", classNames?.label)} {...field.labelProps}>{label}</label>
      <div
        className={cx("kui-file__zone", classNames?.zone)}
        data-over={over ? "" : undefined}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <input
          ref={(n) => { input.current = n; if (typeof ref === "function") ref(n); else if (ref) (ref as { current: HTMLInputElement | null }).current = n; }}
          type="file"
          className="kui-file__input"
          name={name}
          accept={accept}
          multiple={multiple}
          {...field.controlProps}
          onChange={(e) => { take(e.target.files); e.target.value = ""; }}
        />
        <span className="kui-file__prompt" aria-hidden="true">
          {prompt ?? (<><strong>{multiple ? t("file.chooseMany") : t("file.choose")}</strong> {multiple ? t("file.dropMany") : t("file.drop")}</>)}
        </span>
      </div>
      {description ? <p className="kui-field__description" {...field.descriptionProps}>{description}</p> : null}
      {files.length ? (
        <ul className={cx("kui-file__list", classNames?.list)}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={cx("kui-file__item", classNames?.item)}>
              <span className="kui-file__name">{f.name}</span>
              <button type="button" className="kui-file__remove" disabled={disabled} aria-label={`${t("file.remove")}: ${f.name}`} onClick={() => setFiles(files.filter((_, k) => k !== i))}>{t("file.remove")}</button>
            </li>
          ))}
        </ul>
      ) : null}
      {hasErr ? (
        <div className={cx("kui-field__error", classNames?.error)} {...field.errorProps}>
          {rejects.map((r) => <p key={r}>{t(`file.error.${r}` as never)}</p>)}
          {error ? <p>{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
});
