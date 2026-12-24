import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Table, type TableColumn, type TableSort } from "../src/react";
import { compareSortValues, sortRows } from "../src/headless";

interface Row { id: string; name: string; age: number | null; seen: Date; flag?: boolean }
const data: Row[] = [
  { id: "r1", name: "Zeinab", age: 41, seen: new Date("2026-01-03") },
  { id: "r2", name: "adam", age: 9, seen: new Date("2026-01-01") },
  { id: "r3", name: "Mona", age: null, seen: new Date("2026-01-02") },
  { id: "r4", name: "item 10", age: 20, seen: new Date("2026-02-01") },
  { id: "r5", name: "item 2", age: 30, seen: new Date("2026-03-01") },
];
const columns: TableColumn<Row>[] = [
  { id: "name", header: "Name", rowHeader: true, sortable: true, sortValue: (r) => r.name, cell: (r) => r.name },
  { id: "age", header: "Age", numeric: true, sortable: true, sortValue: (r) => r.age, cell: (r) => (r.age ?? "") },
  { id: "note", header: "Note", cell: () => "x" },
];
const names = () => within(document.querySelector("tbody")!).getAllByRole("row").map((r) => r.querySelector("th,td")!.textContent);
const sortBtn = (n: string) => screen.getByRole("button", { name: new RegExp(n) });

afterEach(() => { document.documentElement.removeAttribute("dir"); document.documentElement.removeAttribute("lang"); });

describe("sort helpers (pure)", () => {
  it("compares numbers, dates, booleans and locale-aware numeric text; empty values last", () => {
    expect(compareSortValues(2, 10)).toBeLessThan(0);
    expect(compareSortValues("item 2", "item 10")).toBeLessThan(0);
    expect(compareSortValues("a", "B")).toBeLessThan(0);
    expect(compareSortValues(null, 1)).toBeGreaterThan(0);
    expect(compareSortValues("", "a")).toBeGreaterThan(0);
    expect(compareSortValues(new Date(1), new Date(2))).toBeLessThan(0);
    expect(compareSortValues(false, true)).toBeLessThan(0);
    expect(compareSortValues(undefined, null)).toBe(0);
  });
  it("sortRows is stable, never mutates and keeps empties last in both directions", () => {
    const rows = [{ k: 2, i: 0 }, { k: null, i: 1 }, { k: 1, i: 2 }, { k: 2, i: 3 }];
    const copy = [...rows];
    expect(sortRows(rows, (r) => r.k, "ascending").map((r) => r.i)).toEqual([2, 0, 3, 1]);
    expect(sortRows(rows, (r) => r.k, "descending").map((r) => r.i)).toEqual([0, 3, 2, 1]);
    expect(rows).toEqual(copy);
  });
  it("Arabic text sorts with the Arabic collation", () => {
    const out = sortRows(["ياسر", "أحمد", "سارة"], (s) => s, "ascending", "ar");
    expect(out[0]).toBe("أحمد");
  });
});

describe("Table structure", () => {
  it("is a native table with a caption name, scoped headers, a row header column and a focusable named region", () => {
    render(<Table caption="Patients" columns={columns} rows={data} getRowId={(r) => r.id} />);
    const region = screen.getByRole("region", { name: "Patients" });
    expect(region.tabIndex).toBe(0);
    expect(screen.getByRole("table", { name: "Patients" })).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((h) => h.getAttribute("scope"))).toEqual(["col", "col", "col"]);
    expect(screen.getAllByRole("rowheader")).toHaveLength(5);
    expect(screen.getAllByRole("rowheader")[0]!.getAttribute("scope")).toBe("row");
  });
  it("captionHidden keeps the caption as the name but hides it visually", () => {
    render(<Table caption="Patients" captionHidden columns={columns} rows={data} getRowId={(r) => r.id} />);
    expect(document.querySelector("caption")!.className).toContain("kui-sr-only");
    expect(screen.getByRole("table", { name: "Patients" })).toBeTruthy();
  });
  it("density and sticky header are data attributes; numeric and align are on cells", () => {
    const { container } = render(<Table caption="c" density="compact" stickyHeader columns={columns} rows={data} getRowId={(r) => r.id} />);
    const root = container.firstChild as HTMLElement;
    expect(root.dataset.density).toBe("compact");
    expect(root.hasAttribute("data-sticky")).toBe(true);
    expect(container.querySelectorAll("td[data-numeric]").length).toBe(5);
  });
  it("extension points: classNames, className, rowProps, registry default name", () => {
    const { container } = render(<Table caption="c" className="mine" classNames={{ root: "r", table: "t", row: "rw", cell: "ce" }} rowProps={(r) => ({ "data-row": r.id } as never)} columns={columns} rows={data.slice(0, 1)} getRowId={(r) => r.id} />);
    expect((container.firstChild as HTMLElement).className).toContain("kui-table r mine");
    expect(container.querySelector("table.t")).not.toBeNull();
    expect(container.querySelector("tr.rw[data-row='r1']")).not.toBeNull();
    expect(container.querySelector(".ce")).not.toBeNull();
  });
});

describe("Table sorting", () => {
  it("sort buttons set aria-sort on the active column only and cycle ascending, descending, none", () => {
    const onSortChange = vi.fn();
    render(<Table caption="c" columns={columns} rows={data} getRowId={(r) => r.id} onSortChange={onSortChange} />);
    const headerOf = (n: string) => sortBtn(n).closest("th")!;
    expect(headerOf("Name").hasAttribute("aria-sort")).toBe(false);
    fireEvent.click(sortBtn("Name"));
    expect(headerOf("Name").getAttribute("aria-sort")).toBe("ascending");
    expect(names()).toEqual(["adam", "item 2", "item 10", "Mona", "Zeinab"]);
    fireEvent.click(sortBtn("Name"));
    expect(headerOf("Name").getAttribute("aria-sort")).toBe("descending");
    expect(names()[0]).toBe("Zeinab");
    fireEvent.click(sortBtn("Age"));
    expect(headerOf("Name").hasAttribute("aria-sort")).toBe(false);
    expect(headerOf("Age").getAttribute("aria-sort")).toBe("ascending");
    expect(names()).toEqual(["adam", "item 10", "item 2", "Zeinab", "Mona"]);
    fireEvent.click(sortBtn("Age")); fireEvent.click(sortBtn("Age"));
    expect(headerOf("Age").hasAttribute("aria-sort")).toBe(false);
    expect(names()).toEqual(["Zeinab", "adam", "Mona", "item 10", "item 2"]);
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });
  it("non-sortable columns have no button; sortable ones are real buttons reachable by keyboard", () => {
    render(<Table caption="c" columns={columns} rows={data} getRowId={(r) => r.id} />);
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "Note" }).querySelector("button")).toBeNull();
  });
  it("manual mode never reorders rows but still shows aria-sort", () => {
    render(<Table caption="c" sortMode="manual" sort={{ columnId: "age", direction: "descending" }} columns={columns} rows={data} getRowId={(r) => r.id} />);
    expect(names()[0]).toBe("Zeinab");
    expect(sortBtn("Age").closest("th")!.getAttribute("aria-sort")).toBe("descending");
  });
  it("controlled sort drives the order", () => {
    const Controlled = () => { const [s, set] = useState<TableSort>({ columnId: "name", direction: "descending" }); return <Table caption="c" sort={s} onSortChange={set} columns={columns} rows={data} getRowId={(r) => r.id} />; };
    render(<Controlled />);
    expect(names()[0]).toBe("Zeinab");
    fireEvent.click(sortBtn("Name"));
    expect(sortBtn("Name").closest("th")!.hasAttribute("aria-sort")).toBe(false);
  });
});

describe("Table selection", () => {
  const props = { caption: "c", columns, rows: data, getRowId: (r: Row) => r.id, selectAllLabel: "Select all", selectRowLabel: (r: Row) => `Select ${r.name}` };
  it("multiple: named checkboxes, aria-selected rows, select all with indeterminate state", () => {
    const onSelectionChange = vi.fn();
    render(<Table {...props} selection="multiple" onSelectionChange={onSelectionChange} />);
    const all = screen.getByRole("checkbox", { name: "Select all" }) as HTMLInputElement;
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Mona" }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(["r3"]);
    expect(all.indeterminate).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Select Mona" }).closest("tr")!.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Select adam" }).closest("tr")!.getAttribute("aria-selected")).toBe("false");
    fireEvent.click(all);
    expect(onSelectionChange).toHaveBeenLastCalledWith(expect.arrayContaining(["r1", "r2", "r3", "r4", "r5"]));
    expect(all.checked).toBe(true);
    expect(all.indeterminate).toBe(false);
    fireEvent.click(all);
    expect(onSelectionChange).toHaveBeenLastCalledWith([]);
  });
  it("single: radios, one selection at a time, the header text is visually hidden", () => {
    const onSelectionChange = vi.fn();
    render(<Table {...props} selection="single" onSelectionChange={onSelectionChange} />);
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    fireEvent.click(screen.getByRole("radio", { name: "Select adam" }));
    fireEvent.click(screen.getByRole("radio", { name: "Select Mona" }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(["r3"]);
    expect(screen.getByRole("columnheader", { name: "Select all" })).toBeTruthy();
  });
  it("isRowSelectable disables a row and select all skips it", () => {
    const onSelectionChange = vi.fn();
    render(<Table {...props} selection="multiple" isRowSelectable={(r) => r.id !== "r1"} onSelectionChange={onSelectionChange} />);
    expect((screen.getByRole("checkbox", { name: "Select Zeinab" }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(onSelectionChange.mock.calls.at(-1)![0]).not.toContain("r1");
  });
  it("selection survives a re-sort (ids, not positions)", () => {
    render(<Table {...props} selection="multiple" defaultSelectedIds={["r3"]} />);
    fireEvent.click(sortBtn("Name"));
    expect(screen.getByRole("checkbox", { name: "Select Mona" }).closest("tr")!.getAttribute("aria-selected")).toBe("true");
  });
});

describe("Table states and windowing", () => {
  it("empty slot is one full-width cell", () => {
    render(<Table caption="c" columns={columns} rows={[]} getRowId={(r) => r.id} empty={<p>No patients</p>} />);
    expect(screen.getByText("No patients").closest("td")!.getAttribute("colspan")).toBe("3");
  });
  it("error replaces the body, loading marks aria-busy and announces its label", () => {
    const { rerender } = render(<Table caption="c" columns={columns} rows={data} getRowId={(r) => r.id} error={<p>Could not load</p>} />);
    expect(screen.getByText("Could not load")).toBeTruthy();
    expect(screen.queryByText("Mona")).toBeNull();
    rerender(<Table caption="c" columns={columns} rows={data} getRowId={(r) => r.id} loading loadingLabel="Loading patients" />);
    expect(screen.getByRole("table").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Loading patients");
    expect(screen.queryByText("Mona")).toBeNull();
    rerender(<Table caption="c" columns={columns} rows={data} getRowId={(r) => r.id} loading loadingContent={<p>Please wait</p>} />);
    expect(screen.getByText("Please wait")).toBeTruthy();
  });
  it("virtual window sets aria-rowcount, aria-rowindex and hidden spacers", () => {
    const { container } = render(<Table caption="c" columns={columns} rows={data.slice(2, 4)} getRowId={(r) => r.id} virtual={{ rowCount: 500, offset: 100, paddingStart: 4000, paddingEnd: 8000 }} />);
    expect(screen.getByRole("table").getAttribute("aria-rowcount")).toBe("501");
    expect(container.querySelector("thead tr")!.getAttribute("aria-rowindex")).toBe("1");
    const idx = [...container.querySelectorAll("tbody tr[aria-rowindex]")].map((r) => r.getAttribute("aria-rowindex"));
    expect(idx).toEqual(["102", "103"]);
    expect(container.querySelectorAll("tr.kui-table__spacer[aria-hidden='true']")).toHaveLength(2);
  });
});

describe("Table accessibility (axe) and CSS rules", () => {
  const cases: Array<[string, "ltr" | "rtl", string]> = [["ltr", "ltr", "en"], ["rtl", "rtl", "ar"]];
  for (const [name, dir, lang] of cases) {
    it(`no violations: ${name} (sortable, selectable, sticky)`, async () => {
      document.documentElement.setAttribute("dir", dir);
      document.documentElement.setAttribute("lang", lang);
      const { container } = render(<main><h1>Page</h1><Table caption="Patients" stickyHeader columns={columns} rows={data} getRowId={(r) => r.id} selection="multiple" selectAllLabel="Select all" selectRowLabel={(r) => `Select ${r.name}`} defaultSort={{ columnId: "name", direction: "ascending" }} defaultSelectedIds={["r2"]} /></main>);
      // colour-contrast needs real layout and CSS, which jsdom lacks: the token pairs are gated by scripts/check-contrast.mjs
      const r = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
    });
  }
  it("no violations in the empty, error and loading states", async () => {
    for (const extra of [{ empty: <p>None</p> }, { error: <p>Failed</p> }, { loading: true, loadingLabel: "Loading" }]) {
      const { container, unmount } = render(<main><h1>Page</h1><Table caption="Patients" columns={columns} rows={[]} getRowId={(r) => r.id} {...extra} /></main>);
      const r = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
      unmount();
    }
  });
  it("Table styles use tokens and logical properties only, with sort icons that need no motion", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/styles/components.css", "utf8");
    const start = css.indexOf("/* ------------------------------------------------------------------ Table */");
    const block = css.slice(start, css.indexOf("\n}", start));
    expect(block).not.toMatch(/\b(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(block).not.toMatch(/animation|transition/);
  });
});
