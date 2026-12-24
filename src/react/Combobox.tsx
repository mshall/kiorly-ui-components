import { forwardRef, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "../core";
import { getRovingTarget, useControllableState, useField } from "../headless";
import { useMergedProps } from "./provider";

export interface ComboboxOption {
  value: string;
  /** Plain text: shown in the input once chosen and used by the default filter. */
  label: string;
  /** Optional second line (caller-formatted). */
  description?: ReactNode;
  disabled?: boolean;
  /** Options with the same `group` that sit next to each other are rendered under one heading. */
  group?: string;
}

export interface ComboboxOptionState { active: boolean; chosen: boolean; disabled: boolean }

export interface ComboboxProps {
  /** Required visible label (caller-supplied). */
  label: ReactNode;
  options: ComboboxOption[];
  /** Chosen value (`null` for none). Controlled when defined. */
  value?: string | null;
  defaultValue?: string | null;
  /** Called when the user chooses an option or clears. */
  onValueChange?: (value: string | null, option: ComboboxOption | null) => void;
  /** The text in the input. Controlled when defined. Use it with `onInputChange` to fetch options as the user types. */
  inputValue?: string;
  onInputChange?: (text: string) => void;
  /** Local filtering of `options`. `false` turns it off (you filter or fetch yourself: async options). A function replaces the default (case, accent and Arabic mark insensitive "contains"). */
  filter?: false | ((option: ComboboxOption, query: string) => boolean);
  /** Async: true while options are being fetched. */
  loading?: boolean;
  /** Caller text announced and shown while `loading`. */
  loadingLabel?: string;
  /** Caller text announced and shown when nothing matches (or `emptyContent` to show richer content). */
  emptyLabel?: string;
  emptyContent?: ReactNode;
  /** Caller wording announced after each change, e.g. `(n) => n + " results"`. */
  resultsLabel?: (count: number) => string;
  /** Accessible name of the clear button. Without it there is no clear button. */
  clearLabel?: string;
  /** Slot: custom option content. The default shows `label` and `description`. */
  renderOption?: (option: ComboboxOption, state: ComboboxOptionState) => ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  requiredMark?: ReactNode;
  placeholder?: string;
  id?: string;
  /** Adds a hidden input so a native form posts the chosen value. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  className?: string;
  classNames?: { root?: string; label?: string; control?: string; input?: string; clear?: string; chevron?: string; popup?: string; list?: string; group?: string; groupLabel?: string; option?: string; status?: string; description?: string; error?: string };
}

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const defaultFilter = (o: ComboboxOption, q: string) => norm(o.label).includes(norm(q));

/**
 * Searchable single choice, next to `SelectField` (use `SelectField` for short fixed lists). WAI-ARIA editable combobox with a listbox popup: the input has
 * `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; Down and Up open and move (skipping disabled), Enter chooses, Escape closes,
 * Alt+Down opens without moving. Never intercepts keys during IME composition. Options can be fetched as the user types (`filter={false}`, `onInputChange`,
 * `loading`). Wording is the caller's; layout uses logical properties, so it is correct in RTL.
 */
export const Combobox = forwardRef<HTMLInputElement, ComboboxProps>(function Combobox(raw, ref) {
  const p = useMergedProps("Combobox", raw);
  const { label, options, filter, loading, loadingLabel, emptyLabel, emptyContent, resultsLabel, clearLabel, renderOption, description, error, requiredMark, placeholder, name, required, disabled, autoComplete = "off", className, classNames, id } = p;
  const field = useField({ id, hasDescription: description != null && description !== false, hasError: error != null && error !== false, required, disabled });
  const listId = `${field.ids.controlId}-list`;
  const optId = (i: number) => `${field.ids.controlId}-opt-${i}`;
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
  const listRef = useRef<HTMLUListElement>(null);

  const [value, setValue] = useControllableState<string | null>({ value: p.value, defaultValue: p.defaultValue ?? null, onChange: undefined });
  // remember the chosen option's label even when an async result set no longer contains it
  const [cache] = useState(() => new Map<string, ComboboxOption>());
  for (const o of options) cache.set(o.value, o);
  const chosenOption = value != null ? cache.get(value) ?? null : null;
  const [text, setText] = useControllableState<string>({ value: p.inputValue, defaultValue: chosenOption?.label ?? "", onChange: p.onInputChange });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [dirty, setDirty] = useState(false);
  const composing = useRef(false);

  const visible = useMemo(() => {
    if (filter === false || !dirty || text === "") return options;
    const f = filter ?? defaultFilter;
    return options.filter((o) => f(o, text));
  }, [options, filter, dirty, text]);
  const disabledFlags = useMemo(() => visible.map((o) => !!o.disabled), [visible]);
  const hasList = visible.length > 0;
  const showStatus = open && !hasList && (loading || dirty || text !== "");
  const expanded = open && hasList;

  // keep the input in step with an outside change of `value`
  const lastValue = useRef(value);
  useEffect(() => {
    if (lastValue.current === value) return;
    lastValue.current = value;
    if (value === null) setText("");
    else if (chosenOption) setText(chosenOption.label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  useEffect(() => { setActive((a) => (a >= visible.length ? -1 : a)); }, [visible.length]);
  useEffect(() => {
    if (active < 0) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[id="${optId(active)}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const close = () => { setOpen(false); setActive(-1); };
  const revert = () => { setDirty(false); setText(chosenOption?.label ?? ""); };
  const choose = (o: ComboboxOption) => {
    if (o.disabled) return;
    setValue(o.value);
    lastValue.current = o.value;
    p.onValueChange?.(o.value, o);
    setText(o.label);
    setDirty(false);
    close();
  };
  const clear = () => {
    setValue(null);
    lastValue.current = null;
    p.onValueChange?.(null, null);
    setText("");
    setDirty(false);
    close();
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return; // IME: the candidate window owns these keys
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        if (!e.altKey && hasList) setActive(getRovingTarget(e.key === "ArrowDown" ? "Home" : "End", 0, disabledFlags) ?? -1);
        return;
      }
      if (e.altKey || !hasList) return;
      if (active < 0) setActive(getRovingTarget(e.key === "ArrowDown" ? "Home" : "End", 0, disabledFlags) ?? -1);
      else setActive(getRovingTarget(e.key, active, disabledFlags, { orientation: "vertical" }) ?? active);
    } else if (e.key === "Enter") {
      if (open && active >= 0 && visible[active]) { e.preventDefault(); choose(visible[active]!); }
    } else if (e.key === "Escape") {
      if (open) { e.preventDefault(); close(); }
      else if (dirty) { e.preventDefault(); revert(); }
    } else if (e.key === "Tab") close();
  };

  const status = loading ? loadingLabel : showStatus ? emptyLabel : open && hasList ? resultsLabel?.(visible.length) : undefined;
  const hasText = text !== "";
  const groups: Array<{ key: string; heading?: string; items: Array<{ o: ComboboxOption; i: number }> }> = [];
  visible.forEach((o, i) => {
    const last = groups[groups.length - 1];
    if (last && last.heading === o.group) last.items.push({ o, i });
    else groups.push({ key: `${i}`, heading: o.group, items: [{ o, i }] });
  });
  const optionNode = ({ o, i }: { o: ComboboxOption; i: number }) => {
    const isActive = i === active;
    const chosen = o.value === value;
    return (
      <li
        key={o.value}
        id={optId(i)}
        role="option"
        aria-selected={isActive}
        aria-disabled={o.disabled || undefined}
        data-active={isActive ? "" : undefined}
        data-chosen={chosen ? "" : undefined}
        className={cx("kui-combobox__option", classNames?.option)}
        onMouseDown={(e) => e.preventDefault()}
        onPointerMove={() => { if (!o.disabled && !isActive) setActive(i); }}
        onClick={() => choose(o)}
      >
        {renderOption ? renderOption(o, { active: isActive, chosen, disabled: !!o.disabled }) : (
          <>
            <span className="kui-combobox__label">{o.label}</span>
            {o.description ? <span className="kui-combobox__hint">{o.description}</span> : null}
          </>
        )}
      </li>
    );
  };

  return (
    <div className={cx("kui-field kui-combobox", classNames?.root, className)} data-invalid={error ? "" : undefined} data-disabled={disabled ? "" : undefined} data-open={expanded ? "" : undefined}>
      <label className={cx("kui-field__label", classNames?.label)} {...field.labelProps}>
        {label}
        {required && requiredMark ? <span className="kui-field__required">{requiredMark}</span> : null}
      </label>
      <div className={cx("kui-field__control kui-combobox__control", classNames?.control)}>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && active >= 0 ? optId(active) : undefined}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={text}
          className={cx("kui-field__input", classNames?.input)}
          {...field.controlProps}
          onChange={(e) => { setText(e.target.value); setDirty(true); setOpen(true); setActive(-1); }}
          onKeyDown={onKeyDown}
          onClick={() => { if (!disabled) setOpen(true); }}
          onBlur={() => { close(); revert(); }}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
        />
        {clearLabel && hasText && !disabled ? (
          <button type="button" className={cx("kui-combobox__clear", classNames?.clear)} aria-label={clearLabel} onMouseDown={(e) => e.preventDefault()} onClick={clear}>
            <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2 2l8 8M10 2l-8 8" /></svg>
          </button>
        ) : null}
        <svg className={cx("kui-combobox__chevron", classNames?.chevron)} viewBox="0 0 12 8" aria-hidden="true" focusable="false"><path d="M1 1.5l5 5 5-5" /></svg>
      </div>
      {name ? <input type="hidden" name={name} value={value ?? ""} /> : null}
      {open && (hasList || showStatus) ? (
        <div className={cx("kui-combobox__popup", classNames?.popup)}>
          {hasList ? (
            <ul ref={listRef} id={listId} role="listbox" aria-label={typeof label === "string" ? label : undefined} aria-labelledby={typeof label === "string" ? undefined : field.ids.labelId} aria-busy={loading || undefined} className={cx("kui-combobox__list", classNames?.list)}>
              {groups.map((g) => g.heading ? (
                <li key={g.key} role="presentation" className={cx("kui-combobox__group", classNames?.group)}>
                  <ul role="group" aria-labelledby={`${listId}-g${g.key}`}>
                    <li role="presentation" id={`${listId}-g${g.key}`} className={cx("kui-combobox__group-label", classNames?.groupLabel)}>{g.heading}</li>
                    {g.items.map(optionNode)}
                  </ul>
                </li>
              ) : g.items.map(optionNode))}
            </ul>
          ) : (
            <div className={cx("kui-combobox__empty", classNames?.status)} data-kind={loading ? "loading" : "empty"}>{loading ? loadingLabel : emptyContent ?? emptyLabel}</div>
          )}
        </div>
      ) : null}
      <div role="status" className="kui-sr-only">{status}</div>
      {description ? <p className={cx("kui-field__description", classNames?.description)} {...field.descriptionProps}>{description}</p> : null}
      {error ? <p className={cx("kui-field__error", classNames?.error)} {...field.errorProps}>{error}</p> : null}
    </div>
  );
});
