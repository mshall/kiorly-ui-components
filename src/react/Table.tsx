import { useEffect, useId, useMemo, useRef, type HTMLAttributes, type ReactNode } from "react";
import { cx } from "../core";
import { sortRows, useControllableState, type SortDirection, type SortValue } from "../headless";
import { useKiorlyUI, useMergedProps } from "./provider";

export interface TableColumn<T> {
  id: string;
  /** Caller-supplied, already translated header content. */
  header: ReactNode;
  /** Cell content for a row. */
  cell: (row: T, index: number) => ReactNode;
  /** Renders a sort button in the header. With the default `sortMode="client"` also give `sortValue`. */
  sortable?: boolean;
  /** Value used to sort in the browser (`sortMode="client"`). Text uses locale-aware, numeric-aware comparison; empty values sort last. */
  sortValue?: (row: T) => SortValue;
  /** The cells of this column become `<th scope="row">`: the name of the row for screen readers. Use on the one identifying column. */
  rowHeader?: boolean;
  align?: "start" | "center" | "end";
  /** Numbers and codes: tabular figures, always left to right, aligned to the end edge. */
  numeric?: boolean;
  /** CSS inline size, e.g. `8rem`. */
  width?: string;
  className?: string;
}

export type TableSort = { columnId: string; direction: SortDirection } | null;
export type TableDensity = "compact" | "comfortable" | "spacious";

export interface TableProps<T> {
  /** Visible or hidden caption: the accessible name of the table and of its scroll region (caller-supplied). */
  caption: ReactNode;
  /** Hide the caption visually; it stays the accessible name. */
  captionHidden?: boolean;
  columns: TableColumn<T>[];
  rows: readonly T[];
  /** Stable id per row (selection, React keys). */
  getRowId: (row: T) => string;

  /** `client` (default): this component sorts `rows` with each column's `sortValue`. `manual`: you sort or fetch; `sort` only drives `aria-sort` and the buttons. */
  sortMode?: "client" | "manual";
  sort?: TableSort;
  defaultSort?: TableSort;
  /** Called when a sort button is used: ascending, then descending, then `null` (original order). */
  onSortChange?: (sort: TableSort) => void;
  /** Locale for text comparison. Default: provider `lang`, then the document `lang`. */
  locale?: string;

  /** Adds a first column of checkboxes (`multiple`) or radios (`single`). Default `none`. */
  selection?: "none" | "single" | "multiple";
  selectedIds?: string[];
  defaultSelectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  /** Rows that cannot be selected. */
  isRowSelectable?: (row: T) => boolean;
  /** Caller text: header "select all" checkbox (`multiple`) or the visually hidden column title (`single`). Required with `selection`. */
  selectAllLabel?: string;
  /** Caller text naming each row's checkbox, e.g. `(r) => "Select " + r.name`. Required with `selection`. */
  selectRowLabel?: (row: T) => string;

  stickyHeader?: boolean;
  density?: TableDensity;

  /** Shown instead of the rows while `loading`; default is skeleton rows. Never a spinner-only region: pass text in `loadingLabel` too. */
  loading?: boolean;
  loadingContent?: ReactNode;
  /** Caller text announced while loading (visually hidden). */
  loadingLabel?: string;
  /** Replaces the body when set (for example an `ErrorState` with a retry button). */
  error?: ReactNode;
  /** Shown when there are no rows (for example an `EmptyState`). */
  empty?: ReactNode;

  /** Extension point for windowing. Pass only the visible rows in `rows` and describe the window; the Table adds `aria-rowcount`, `aria-rowindex` and the spacer rows. No virtualization ships in the library. */
  virtual?: { rowCount: number; /** Index of the first rendered row in the full data set (0-based). */ offset: number; paddingStart?: number; paddingEnd?: number };
  /** Props for one `<tr>` (data attributes, `onClick`, a link wrapper's class). Never replace `aria-selected` or `aria-rowindex`. */
  rowProps?: (row: T, index: number) => HTMLAttributes<HTMLTableRowElement>;

  className?: string;
  classNames?: { root?: string; table?: string; caption?: string; head?: string; headerCell?: string; sortButton?: string; body?: string; row?: string; cell?: string; selectCell?: string; state?: string };
}

const SortIcon = ({ direction }: { direction?: SortDirection }) => (
  <svg className="kui-table__sort-icon" viewBox="0 0 10 14" aria-hidden="true" focusable="false" data-direction={direction ?? "none"}>
    <path className="kui-table__sort-up" d="M5 1 9 5.5H1z" />
    <path className="kui-table__sort-down" d="M5 13 1 8.5h8z" />
  </svg>
);

/**
 * Data table: a native `<table>` with a caption, `scope`d headers, sortable column buttons with `aria-sort`, optional row selection, a sticky header, density, and
 * slots for the loading, error and empty states. Wording is the caller's. Headless-first: it renders no pagination or filters (compose those around it) and ships no
 * virtualization (see `virtual`).
 */
export function Table<T>(raw: TableProps<T>) {
  const p = useMergedProps("Table", raw);
  const {
    caption, captionHidden, columns, rows, getRowId, sortMode = "client", selection = "none", isRowSelectable, selectAllLabel, selectRowLabel,
    stickyHeader, density = "comfortable", loading, loadingContent, loadingLabel, error, empty, virtual, rowProps, className, classNames,
  } = p;
  const id = `kui-${useId().replace(/:/g, "")}`;
  const ui = useKiorlyUI();
  const locale = p.locale ?? ui.lang ?? (typeof document !== "undefined" ? document.documentElement.lang || undefined : undefined);

  const [sort, setSort] = useControllableState<TableSort>({ value: p.sort, defaultValue: p.defaultSort ?? null, onChange: p.onSortChange });
  const [selected, setSelected] = useControllableState<string[]>({ value: p.selectedIds, defaultValue: p.defaultSelectedIds ?? [], onChange: p.onSelectionChange });

  const sortedRows = useMemo(() => {
    const col = sort ? columns.find((c) => c.id === sort.columnId) : undefined;
    if (sortMode !== "client" || !sort || !col?.sortValue) return rows;
    return sortRows(rows, col.sortValue, sort.direction, locale);
  }, [rows, columns, sort, sortMode, locale]);

  const onSortClick = (columnId: string) => {
    if (sort?.columnId !== columnId) setSort({ columnId, direction: "ascending" });
    else if (sort.direction === "ascending") setSort({ columnId, direction: "descending" });
    else setSort(null);
  };

  const selectable = selection !== "none";
  const selectableRows = sortedRows.filter((r) => !isRowSelectable || isRowSelectable(r));
  const selectedSet = new Set(selected);
  const selectedCount = selectableRows.filter((r) => selectedSet.has(getRowId(r))).length;
  const allSelected = selectableRows.length > 0 && selectedCount === selectableRows.length;
  const someSelected = selectedCount > 0 && !allSelected;
  const headCheck = useRef<HTMLInputElement>(null);
  useEffect(() => { if (headCheck.current) headCheck.current.indeterminate = someSelected; }, [someSelected]);

  const toggleAll = () => {
    const ids = selectableRows.map(getRowId);
    setSelected(allSelected ? selected.filter((x) => !ids.includes(x)) : Array.from(new Set([...selected, ...ids])));
  };
  const toggleRow = (rowId: string) => {
    if (selection === "single") setSelected(selectedSet.has(rowId) ? [] : [rowId]);
    else setSelected(selectedSet.has(rowId) ? selected.filter((x) => x !== rowId) : [...selected, rowId]);
  };

  const colCount = columns.length + (selectable ? 1 : 0);
  const state = (content: ReactNode, kind: string) => (
    <tr className={cx("kui-table__row", classNames?.row)} data-state={kind}>
      <td colSpan={colCount} className={cx("kui-table__state", classNames?.state)}>{content}</td>
    </tr>
  );

  let body: ReactNode;
  if (error) body = state(error, "error");
  else if (loading) {
    body = loadingContent !== undefined ? state(loadingContent, "loading") : Array.from({ length: 3 }, (_, i) => (
      <tr key={i} className={cx("kui-table__row", classNames?.row)} data-state="loading" aria-hidden="true">
        <td colSpan={colCount} className="kui-table__state"><span className="kui-skeleton kui-table__skeleton" /></td>
      </tr>
    ));
  } else if (sortedRows.length === 0) body = state(empty ?? null, "empty");
  else {
    const offset = virtual?.offset ?? 0;
    body = (
      <>
        {virtual?.paddingStart ? <tr aria-hidden="true" className="kui-table__spacer" style={{ blockSize: virtual.paddingStart }} /> : null}
        {sortedRows.map((row, index) => {
          const rowId = getRowId(row);
          const on = selectedSet.has(rowId);
          const can = !isRowSelectable || isRowSelectable(row);
          const extra = rowProps?.(row, index) ?? {};
          return (
            <tr
              key={rowId}
              {...extra}
              className={cx("kui-table__row", classNames?.row, extra.className)}
              aria-selected={selectable ? on : undefined}
              aria-rowindex={virtual ? offset + index + 2 : undefined}
              data-selected={on ? "" : undefined}
            >
              {selectable ? (
                <td className={cx("kui-table__cell kui-table__select", classNames?.selectCell)}>
                  <label className="kui-table__check">
                    <input type={selection === "single" ? "radio" : "checkbox"} name={selection === "single" ? `${id}-select` : undefined} checked={on} disabled={!can} aria-label={selectRowLabel?.(row)} onChange={() => toggleRow(rowId)} />
                  </label>
                </td>
              ) : null}
              {columns.map((c) => {
                const props = { className: cx("kui-table__cell", classNames?.cell, c.className), "data-align": c.align, "data-numeric": c.numeric ? "" : undefined };
                return c.rowHeader ? <th key={c.id} scope="row" {...props}>{c.cell(row, index)}</th> : <td key={c.id} {...props}>{c.cell(row, index)}</td>;
              })}
            </tr>
          );
        })}
        {virtual?.paddingEnd ? <tr aria-hidden="true" className="kui-table__spacer" style={{ blockSize: virtual.paddingEnd }} /> : null}
      </>
    );
  }

  return (
    <div
      role="region"
      aria-labelledby={`${id}-caption`}
      tabIndex={0}
      className={cx("kui-table", classNames?.root, className)}
      data-density={density}
      data-sticky={stickyHeader ? "" : undefined}
    >
      <table className={cx("kui-table__table", classNames?.table)} aria-busy={loading || undefined} aria-rowcount={virtual ? virtual.rowCount + 1 : undefined}>
        <caption id={`${id}-caption`} className={cx("kui-table__caption", captionHidden && "kui-sr-only", classNames?.caption)}>{caption}</caption>
        <thead className={cx("kui-table__head", classNames?.head)}>
          <tr aria-rowindex={virtual ? 1 : undefined}>
            {selectable ? (
              <th scope="col" className={cx("kui-table__th kui-table__select", classNames?.headerCell)}>
                {selection === "multiple" ? (
                  <label className="kui-table__check">
                    <input ref={headCheck} type="checkbox" checked={allSelected} disabled={selectableRows.length === 0} aria-label={selectAllLabel} onChange={toggleAll} />
                  </label>
                ) : <span className="kui-sr-only">{selectAllLabel}</span>}
              </th>
            ) : null}
            {columns.map((c) => {
              const active = sort?.columnId === c.id ? sort.direction : undefined;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={c.sortable ? active ?? undefined : undefined}
                  className={cx("kui-table__th", classNames?.headerCell, c.className)}
                  data-align={c.align}
                  data-numeric={c.numeric ? "" : undefined}
                  style={c.width ? { inlineSize: c.width } : undefined}
                >
                  {c.sortable ? (
                    <button type="button" className={cx("kui-table__sort", classNames?.sortButton)} onClick={() => onSortClick(c.id)}>
                      <span>{c.header}</span>
                      <SortIcon direction={active} />
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={cx("kui-table__body", classNames?.body)}>{body}</tbody>
      </table>
      {loading && loadingLabel ? <p role="status" className="kui-sr-only">{loadingLabel}</p> : null}
    </div>
  );
}
