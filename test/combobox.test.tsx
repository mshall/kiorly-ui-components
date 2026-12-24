import { useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Combobox, type ComboboxOption } from "../src/react";

const options: ComboboxOption[] = [
  { value: "cairo", label: "Cairo", description: "Egypt" },
  { value: "alex", label: "Alexandria" },
  { value: "giza", label: "Giza", disabled: true },
  { value: "luxor", label: "Luxor" },
];
const input = () => screen.getByRole("combobox") as HTMLInputElement;
const optionNames = () => screen.queryAllByRole("option").map((o) => o.querySelector(".kui-combobox__label")?.textContent ?? o.textContent);
const activeText = () => document.getElementById(input().getAttribute("aria-activedescendant") ?? "")?.textContent ?? null;
const key = (k: string, init: object = {}) => fireEvent.keyDown(input(), { key: k, ...init });
const type = (text: string) => fireEvent.change(input(), { target: { value: text } });

afterEach(() => { document.documentElement.removeAttribute("dir"); document.documentElement.removeAttribute("lang"); });

describe("Combobox ARIA wiring", () => {
  it("is a labelled combobox with list autocomplete, collapsed by default", () => {
    render(<Combobox label="City" options={options} />);
    expect(screen.getByRole("combobox", { name: "City" })).toBe(input());
    expect(input().getAttribute("aria-autocomplete")).toBe("list");
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(input().hasAttribute("aria-controls")).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("opens with the listbox linked by aria-controls and aria-activedescendant", () => {
    render(<Combobox label="City" options={options} />);
    key("ArrowDown");
    const list = screen.getByRole("listbox", { name: "City" });
    expect(input().getAttribute("aria-expanded")).toBe("true");
    expect(input().getAttribute("aria-controls")).toBe(list.id);
    expect(activeText()).toBe("CairoEgypt");
    expect(screen.getAllByRole("option")[0]!.getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("option")[1]!.getAttribute("aria-selected")).toBe("false");
    expect(screen.getAllByRole("option")[2]!.getAttribute("aria-disabled")).toBe("true");
  });
  it("field wiring: description, error, required and name", () => {
    const { container } = render(<Combobox label="City" options={options} description="Where" error="Pick one" required requiredMark="*" name="city" defaultValue="alex" />);
    expect(input().getAttribute("aria-describedby")).toContain("-desc");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(input().required).toBe(true);
    expect((container.querySelector("input[type=hidden]") as HTMLInputElement).value).toBe("alex");
    expect(input().value).toBe("Alexandria");
  });
});

describe("Combobox keyboard", () => {
  it("Down and Up move through options, skip disabled and wrap; Alt+Down opens without moving", () => {
    render(<Combobox label="City" options={options} />);
    key("ArrowDown", { altKey: true });
    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(activeText()).toBeNull();
    key("ArrowDown"); expect(activeText()).toBe("CairoEgypt");
    key("ArrowDown"); expect(activeText()).toBe("Alexandria");
    key("ArrowDown"); expect(activeText()).toBe("Luxor");
    key("ArrowDown"); expect(activeText()).toBe("CairoEgypt");
    key("ArrowUp"); expect(activeText()).toBe("Luxor");
  });
  it("ArrowUp on a closed combobox opens on the last enabled option", () => {
    render(<Combobox label="City" options={options} />);
    key("ArrowUp");
    expect(activeText()).toBe("Luxor");
  });
  it("Enter chooses the active option, fills the input, closes and reports", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} onValueChange={onValueChange} />);
    key("ArrowDown"); key("ArrowDown");
    key("Enter");
    expect(onValueChange).toHaveBeenCalledWith("alex", options[1]);
    expect(input().value).toBe("Alexandria");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input().getAttribute("aria-expanded")).toBe("false");
  });
  it("Enter without an active option does not choose or swallow the key", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} onValueChange={onValueChange} />);
    type("lux");
    const notPrevented = fireEvent.keyDown(input(), { key: "Enter" });
    expect(notPrevented).toBe(true);
    expect(onValueChange).not.toHaveBeenCalled();
  });
  it("Escape closes; a second Escape reverts typed text to the chosen label", () => {
    render(<Combobox label="City" options={options} defaultValue="cairo" />);
    type("xyz");
    key("Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(input().value).toBe("xyz");
    key("Escape");
    expect(input().value).toBe("Cairo");
  });
  it("blur closes and reverts to the chosen label (strict single choice)", () => {
    render(<Combobox label="City" options={options} defaultValue="cairo" />);
    type("lux");
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.blur(input());
    expect(input().value).toBe("Cairo");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("typing filters (case and accent insensitive) and resets the active option", () => {
    render(<Combobox label="City" options={[...options, { value: "m", label: "Mónaco" }]} />);
    type("MON");
    expect(optionNames()).toEqual(["Mónaco"]);
    type("a");
    expect(activeText()).toBeNull();
    expect(optionNames()).toEqual(["Cairo", "Alexandria", "Giza", "Mónaco"]);
  });
  it("opening with a chosen value shows every option, not only the chosen one", () => {
    render(<Combobox label="City" options={options} defaultValue="cairo" />);
    key("ArrowDown");
    expect(optionNames()).toHaveLength(4);
  });
  it("click on an option chooses it; mouse down does not steal focus", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} onValueChange={onValueChange} />);
    fireEvent.click(input());
    const luxor = screen.getByRole("option", { name: "Luxor" });
    expect(fireEvent.mouseDown(luxor)).toBe(false); // default prevented: the input keeps focus
    fireEvent.click(luxor);
    expect(onValueChange).toHaveBeenCalledWith("luxor", options[3]);
  });
  it("a disabled option cannot be chosen", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} onValueChange={onValueChange} />);
    key("ArrowDown", { altKey: true });
    fireEvent.click(screen.getByRole("option", { name: "Giza" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("Combobox IME safety", () => {
  it("ignores Arrow, Enter and Escape while composing (composition events, isComposing and keyCode 229)", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} onValueChange={onValueChange} />);
    key("ArrowDown", { altKey: true });
    fireEvent.compositionStart(input());
    key("ArrowDown"); key("Enter"); key("Escape");
    expect(activeText()).toBeNull();
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.compositionEnd(input());
    key("ArrowDown", { isComposing: true });
    expect(activeText()).toBeNull();
    key("Enter", { keyCode: 229 });
    expect(onValueChange).not.toHaveBeenCalled();
    key("ArrowDown");
    expect(activeText()).toBe("CairoEgypt");
  });
});

describe("Combobox clear, empty, async", () => {
  it("clear button is named by the caller, clears value and text, returns focus", () => {
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={options} defaultValue="cairo" clearLabel="Clear city" onValueChange={onValueChange} name="c" />);
    fireEvent.click(screen.getByRole("button", { name: "Clear city" }));
    expect(onValueChange).toHaveBeenCalledWith(null, null);
    expect(input().value).toBe("");
    expect(document.activeElement).toBe(input());
    expect(screen.queryByRole("button", { name: "Clear city" })).toBeNull();
  });
  it("no clear button without clearLabel", () => {
    render(<Combobox label="City" options={options} defaultValue="cairo" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("empty state is shown and announced, aria-expanded stays false", () => {
    render(<Combobox label="City" options={options} emptyLabel="No city found" />);
    type("zzz");
    expect(within(document.querySelector(".kui-combobox__popup")!).getByText("No city found")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("No city found");
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("emptyContent slot replaces the text", () => {
    render(<Combobox label="City" options={[]} emptyContent={<button type="button">Add city</button>} />);
    type("q");
    expect(screen.getByRole("button", { name: "Add city" })).toBeTruthy();
  });
  it("results count is announced when the caller supplies wording", () => {
    render(<Combobox label="City" options={options} resultsLabel={(n) => `${n} results`} />);
    key("ArrowDown", { altKey: true });
    expect(screen.getByRole("status").textContent).toBe("4 results");
  });
  it("async: filter=false leaves options to the caller, input changes are reported, loading is announced and keeps the chosen label", () => {
    const calls: string[] = [];
    const Async = () => {
      const [opts, setOpts] = useState<ComboboxOption[]>([]);
      const [loading, setLoading] = useState(false);
      return <>
        <Combobox label="Patient" options={opts} filter={false} loading={loading} loadingLabel="Searching" emptyLabel="None" onInputChange={(t) => calls.push(t)} />
        <button onClick={() => { setLoading(true); }}>start</button>
        <button onClick={() => { setLoading(false); setOpts([{ value: "p1", label: "Mona Ali" }, { value: "p2", label: "Adam" }]); }}>done</button>
        <button onClick={() => { setOpts([]); }}>drop</button>
      </>;
    };
    render(<Async />);
    type("mo");
    expect(calls).toEqual(["mo"]);
    fireEvent.click(screen.getByText("start"));
    expect(screen.getByRole("status").textContent).toBe("Searching");
    expect(document.querySelector(".kui-combobox__empty")!.textContent).toBe("Searching");
    fireEvent.click(screen.getByText("done"));
    expect(optionNames()).toEqual(["Mona Ali", "Adam"]); // not filtered locally by "mo" (Adam stays)
    key("ArrowDown"); key("Enter");
    expect(input().value).toBe("Mona Ali");
    fireEvent.click(screen.getByText("drop"));
    expect(input().value).toBe("Mona Ali"); // the chosen label survives a new result set
  });
  it("groups render under headings with role group", () => {
    render(<Combobox label="City" options={[{ value: "a", label: "A", group: "North" }, { value: "b", label: "B", group: "North" }, { value: "c", label: "C", group: "South" }]} />);
    key("ArrowDown", { altKey: true });
    const groups = screen.getAllByRole("group");
    expect(groups).toHaveLength(2);
    expect(screen.getByRole("group", { name: "North" })).toBeTruthy();
    expect(within(groups[0]!).getAllByRole("option")).toHaveLength(2);
  });
});

describe("Combobox control and extension points", () => {
  it("controlled value and input text follow the parent", () => {
    const { rerender } = render(<Combobox label="City" options={options} value="cairo" inputValue="Cairo" onValueChange={() => {}} />);
    expect(input().value).toBe("Cairo");
    rerender(<Combobox label="City" options={options} value="luxor" inputValue="Luxor" onValueChange={() => {}} />);
    expect(input().value).toBe("Luxor");
  });
  it("external value change updates the text", () => {
    const { rerender } = render(<Combobox label="City" options={options} value="cairo" />);
    expect(input().value).toBe("Cairo");
    rerender(<Combobox label="City" options={options} value="alex" />);
    expect(input().value).toBe("Alexandria");
    rerender(<Combobox label="City" options={options} value={null} />);
    expect(input().value).toBe("");
  });
  it("custom filter, renderOption slot and classNames", () => {
    const { container } = render(<Combobox label="City" options={options} filter={(o, q) => o.value.startsWith(q)} renderOption={(o, s) => <b data-chosen={s.chosen}>{o.label.toUpperCase()}</b>} classNames={{ option: "opt", popup: "pop", root: "r" }} className="mine" />);
    type("gi");
    expect(screen.getByRole("option").textContent).toBe("GIZA");
    expect(container.querySelector(".pop")).not.toBeNull();
    expect(container.querySelector("li.opt")).not.toBeNull();
    expect((container.firstChild as HTMLElement).className).toContain("kui-combobox r mine");
  });
  it("disabled blocks opening and the clear button", () => {
    render(<Combobox label="City" options={options} disabled defaultValue="cairo" clearLabel="Clear" />);
    expect(input().disabled).toBe(true);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("ref reaches the input", () => {
    let el: HTMLInputElement | null = null;
    render(<Combobox label="City" options={options} ref={(n) => { el = n; }} />);
    expect(el).toBe(input());
  });
  it("RTL: renders and filters Arabic text; keys do not depend on direction", () => {
    document.documentElement.setAttribute("dir", "rtl");
    render(<Combobox label="المدينة" options={[{ value: "c", label: "القاهرة" }, { value: "a", label: "الإسكندرية" }]} />);
    type("قاهر");
    expect(optionNames()).toEqual(["القاهرة"]);
    key("ArrowDown"); key("Enter");
    expect(input().value).toBe("القاهرة");
  });
  it("RTL Arabic marks are ignored when filtering", () => {
    render(<Combobox label="x" options={[{ value: "c", label: "الْقَاهِرَة" }]} />);
    type("القاهرة");
    expect(optionNames()).toEqual(["الْقَاهِرَة"]);
  });
});

describe("Combobox accessibility (axe) and CSS rules", () => {
  const cases: Array<[string, "ltr" | "rtl", string]> = [["ltr", "ltr", "en"], ["rtl", "rtl", "ar"]];
  for (const [name, dir, lang] of cases) {
    it(`no violations: ${name} closed, open with groups, empty and loading`, async () => {
      document.documentElement.setAttribute("dir", dir);
      document.documentElement.setAttribute("lang", lang);
      const grouped: ComboboxOption[] = [{ value: "a", label: "Alpha", group: "G1", description: "d" }, { value: "b", label: "Beta", group: "G1", disabled: true }, { value: "c", label: "Gamma" }];
      const { container, unmount } = render(<main><h1>Page</h1><Combobox label="Pick" options={grouped} clearLabel="Clear" description="Hint" defaultValue="a" /></main>);
      const run = async () => (await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`);
      expect(await run()).toEqual([]);
      key("ArrowDown"); key("ArrowDown");
      expect(await run()).toEqual([]);
      unmount();
      const e = render(<main><h1>Page</h1><Combobox label="Pick" options={[]} emptyLabel="None" /></main>);
      type("q");
      expect((await axe.run(e.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
      e.unmount();
      const l = render(<main><h1>Page</h1><Combobox label="Pick" options={[]} loading loadingLabel="Searching" /></main>);
      key("ArrowDown", { altKey: true });
      expect((await axe.run(l.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    });
  }
  it("Combobox styles use tokens and logical properties only and have no motion", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/styles/components.css", "utf8");
    const start = css.indexOf("/* ------------------------------------------------------------------ Combobox */");
    const block = css.slice(start, css.indexOf("\n}", start));
    expect(block).not.toMatch(/\b(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(block).not.toMatch(/animation|transition/); // nothing to reduce: reduced-motion safe by construction
  });
});
