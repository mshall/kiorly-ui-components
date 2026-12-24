import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Tabs, type TabItem } from "../src/react";
import { getRovingTarget } from "../src/headless";

const items: TabItem[] = [
  { id: "a", label: "Overview", panel: <p>Panel A</p> },
  { id: "b", label: "Notes", panel: <p>Panel B</p>, endAddon: <span>3</span> },
  { id: "c", label: "Labs", panel: <p>Panel C</p>, disabled: true },
  { id: "d", label: "Billing", panel: <p>Panel D</p> },
];
const tabs = () => screen.getAllByRole("tab");
const focused = () => document.activeElement?.textContent ?? "";

afterEach(() => { document.documentElement.removeAttribute("dir"); document.documentElement.removeAttribute("lang"); });

describe("getRovingTarget (pure)", () => {
  const dis = [false, false, true, false];
  it("skips disabled, wraps, and honours Home and End", () => {
    expect(getRovingTarget("ArrowRight", 1, dis)).toBe(3);
    expect(getRovingTarget("ArrowRight", 3, dis)).toBe(0);
    expect(getRovingTarget("ArrowLeft", 0, dis)).toBe(3);
    expect(getRovingTarget("Home", 3, dis)).toBe(0);
    expect(getRovingTarget("End", 0, dis)).toBe(3);
  });
  it("reverses inline arrows in RTL and uses Up/Down when vertical", () => {
    expect(getRovingTarget("ArrowLeft", 0, dis, { rtl: true })).toBe(1);
    expect(getRovingTarget("ArrowRight", 1, dis, { rtl: true })).toBe(0);
    expect(getRovingTarget("ArrowDown", 0, dis, { orientation: "vertical" })).toBe(1);
    expect(getRovingTarget("ArrowRight", 0, dis, { orientation: "vertical" })).toBeNull();
    expect(getRovingTarget("ArrowDown", 0, dis)).toBeNull();
  });
  it("does not wrap with loop=false and returns null when nothing is enabled", () => {
    expect(getRovingTarget("ArrowLeft", 0, dis, { loop: false })).toBeNull();
    expect(getRovingTarget("ArrowRight", 0, [true, true])).toBeNull();
    expect(getRovingTarget("Home", 0, [true])).toBeNull();
  });
});

describe("Tabs", () => {
  it("has tablist, tab, tabpanel roles with aria-selected, aria-controls and aria-labelledby", () => {
    render(<Tabs label="Visit sections" items={items} />);
    expect(screen.getByRole("tablist", { name: "Visit sections" })).toHaveProperty("tagName", "DIV");
    const t = tabs();
    expect(t).toHaveLength(4);
    expect(t[0]!.getAttribute("aria-selected")).toBe("true");
    expect(t[1]!.getAttribute("aria-selected")).toBe("false");
    const panel = screen.getByRole("tabpanel", { name: "Overview" });
    expect(panel.id).toBe(t[0]!.getAttribute("aria-controls"));
    expect(panel.textContent).toBe("Panel A");
    // inactive panels exist (valid aria-controls) but are hidden and empty
    const hidden = document.querySelectorAll('[role="tabpanel"][hidden]');
    expect(hidden).toHaveLength(3);
    hidden.forEach((h) => expect(h.textContent).toBe(""));
    expect(t[1]!.textContent).toBe("Notes3");
  });
  it("roving tabindex: one tab stop on the selected tab", () => {
    render(<Tabs label="x" items={items} defaultValue="b" />);
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1]);
  });
  it("automatic activation: arrows move focus and select; disabled skipped; Home/End", () => {
    const onValueChange = vi.fn();
    render(<Tabs label="x" items={items} onValueChange={onValueChange} />);
    tabs()[0]!.focus();
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowRight" });
    expect(focused()).toBe("Notes3");
    expect(onValueChange).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(tabs()[1]!, { key: "ArrowRight" });
    expect(focused()).toBe("Billing");
    expect(screen.getByRole("tabpanel", { name: "Billing" }).textContent).toBe("Panel D");
    fireEvent.keyDown(tabs()[3]!, { key: "Home" });
    expect(focused()).toBe("Overview");
    fireEvent.keyDown(tabs()[0]!, { key: "End" });
    expect(focused()).toBe("Billing");
    fireEvent.keyDown(tabs()[3]!, { key: "ArrowRight" });
    expect(focused()).toBe("Overview");
  });
  it("manual activation: arrows only move focus; click, Enter or Space selects (native button)", () => {
    const onValueChange = vi.fn();
    render(<Tabs label="x" items={items} activation="manual" onValueChange={onValueChange} />);
    tabs()[0]!.focus();
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowRight" });
    expect(focused()).toBe("Notes3");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(tabs()[0]!.getAttribute("aria-selected")).toBe("true");
    fireEvent.click(tabs()[1]!);
    expect(onValueChange).toHaveBeenCalledWith("b");
    expect(tabs()[1]!.getAttribute("aria-selected")).toBe("true");
  });
  it("RTL: Left arrow goes to the next tab, Right to the previous (document dir)", () => {
    document.documentElement.setAttribute("dir", "rtl");
    render(<Tabs label="x" items={items} />);
    tabs()[0]!.focus();
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowLeft" });
    expect(focused()).toBe("Notes3");
    fireEvent.keyDown(tabs()[1]!, { key: "ArrowRight" });
    expect(focused()).toBe("Overview");
  });
  it("the dir prop wins over the document and is set on the root", () => {
    const { container } = render(<Tabs label="x" items={items} dir="rtl" />);
    expect((container.firstChild as HTMLElement).getAttribute("dir")).toBe("rtl");
    tabs()[0]!.focus();
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowLeft" });
    expect(focused()).toBe("Notes3");
  });
  it("vertical: aria-orientation, Up and Down; inline arrows ignored", () => {
    render(<Tabs label="x" items={items} orientation="vertical" />);
    expect(screen.getByRole("tablist").getAttribute("aria-orientation")).toBe("vertical");
    tabs()[0]!.focus();
    const ignored = fireEvent.keyDown(tabs()[0]!, { key: "ArrowRight" });
    expect(ignored).toBe(true);
    expect(focused()).toBe("Overview");
    fireEvent.keyDown(tabs()[0]!, { key: "ArrowDown" });
    expect(focused()).toBe("Notes3");
  });
  it("disabled tabs are not selectable and a disabled value falls back to the first enabled", () => {
    render(<Tabs label="x" items={items} value="c" />);
    expect(tabs()[2]!).toHaveProperty("disabled", true);
    expect(tabs()[0]!.getAttribute("aria-selected")).toBe("true");
  });
  it("controlled value is respected and unmounts inactive panels unless keepMounted", () => {
    const { rerender } = render(<Tabs label="x" items={items} value="b" />);
    expect(screen.getByRole("tabpanel", { name: "Notes3" }).textContent).toBe("Panel B");
    expect(screen.queryByText("Panel A")).toBeNull();
    rerender(<Tabs label="x" items={items} value="b" keepMounted />);
    expect(document.body.textContent).toContain("Panel A");
    expect(document.querySelector('[role="tabpanel"][hidden]')).not.toBeNull();
  });
  it("extension points: classNames, className and startIcon (aria-hidden)", () => {
    const { container } = render(<Tabs label="x" className="mine" classNames={{ list: "l", tab: "t", panel: "p", root: "r" }} items={[{ id: "a", label: "A", panel: "x", startIcon: <svg /> }]} />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toContain("kui-tabs r mine");
    expect(container.querySelector(".kui-tabs__list.l")).not.toBeNull();
    expect(container.querySelector(".kui-tabs__tab.t")).not.toBeNull();
    expect(container.querySelector(".kui-tabs__panel.p")).not.toBeNull();
    expect(container.querySelector(".kui-tabs__icon")!.getAttribute("aria-hidden")).toBe("true");
  });
  it("renders nothing breakable with no items", () => {
    const { container } = render(<Tabs label="x" items={[]} />);
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(0);
  });
});

describe("Tabs accessibility (axe)", () => {
  const cases: Array<[string, "ltr" | "rtl", string]> = [["ltr", "ltr", "en"], ["rtl", "rtl", "ar"]];
  for (const [name, dir, lang] of cases) {
    for (const orientation of ["horizontal", "vertical"] as const) {
      it(`no violations: ${name} ${orientation}`, async () => {
        document.documentElement.setAttribute("dir", dir);
        document.documentElement.setAttribute("lang", lang);
        const { container } = render(<main><h1>Page</h1><Tabs label="Sections" items={items} orientation={orientation} keepMounted /></main>);
        // colour-contrast needs real layout and CSS, which jsdom lacks: the token pairs are gated by scripts/check-contrast.mjs
        const r = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
        expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
      });
    }
  }
});

describe("Tabs reduced motion and tokens (CSS)", () => {
  it("styles use only tokens, logical properties and a reduced-motion guard", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/styles/components.css", "utf8");
    const start = css.indexOf("/* ------------------------------------------------------------------ Tabs */");
    const block = css.slice(start, css.indexOf("\n}", start));
    expect(block).not.toMatch(/\b(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(block).toMatch(/prefers-reduced-motion: reduce\)[^}]*kui-tabs__tab[^}]*transition: none/);
  });
});
