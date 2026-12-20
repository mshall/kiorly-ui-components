import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Dialog, Sheet, SelectField } from "../src/react";
import { AppShell, SignInShell, SlotPicker, type SignInLabels } from "../src/patterns";
import { Card, CardLabel, Stat } from "../src/entries/cards";
import { filterCommands } from "../src/entries/shell";

beforeAll(() => {
  // jsdom has no modal <dialog>: emulate the two methods the component uses
  const proto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  proto.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  proto.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
});

describe("Dialog and Sheet", () => {
  it("opens and closes with the open prop, is named by its title and described", () => {
    const { rerender } = render(<Dialog open={false} onOpenChange={() => {}} title="Cancel visit" description="This cannot be undone">body</Dialog>);
    const d = document.querySelector("dialog")!;
    expect(d.hasAttribute("open")).toBe(false);
    rerender(<Dialog open onOpenChange={() => {}} title="Cancel visit" description="This cannot be undone">body</Dialog>);
    expect(d.hasAttribute("open")).toBe(true);
    expect(document.getElementById(d.getAttribute("aria-labelledby")!)?.textContent).toBe("Cancel visit");
    expect(document.getElementById(d.getAttribute("aria-describedby")!)?.textContent).toBe("This cannot be undone");
  });
  it("Escape (cancel) and backdrop click ask to close; the product owns the state", () => {
    const onOpenChange = vi.fn();
    render(<Dialog open onOpenChange={onOpenChange} title="T" closeLabel="Close">x</Dialog>);
    const d = document.querySelector("dialog")!;
    const cancel = new Event("cancel", { cancelable: true });
    d.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    onOpenChange.mockClear();
    fireEvent.click(screen.getByText("x"));
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.click(d);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    onOpenChange.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Close", hidden: true }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it("dismissible=false ignores Escape and backdrop", () => {
    const onOpenChange = vi.fn();
    render(<Dialog open dismissible={false} onOpenChange={onOpenChange} title="T">x</Dialog>);
    const d = document.querySelector("dialog")!;
    d.dispatchEvent(new Event("cancel", { cancelable: true }));
    fireEvent.click(d);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
  it("Sheet defaults to the end edge", () => {
    render(<Sheet open onOpenChange={() => {}} title="Filters">x</Sheet>);
    expect(document.querySelector("dialog")!.dataset.side).toBe("end");
  });
});

describe("SelectField", () => {
  it("is a labelled native select with options, placeholder and error wiring", () => {
    render(<SelectField label="City" placeholder="Choose" options={[{ value: "c", label: "Cairo" }, { value: "a", label: "Alex", disabled: true }]} error="Required" required />);
    const s = screen.getByLabelText("City") as HTMLSelectElement;
    expect(s.tagName).toBe("SELECT");
    expect(s.options).toHaveLength(3);
    expect(s.options[2]!.disabled).toBe(true);
    expect(s.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(s.getAttribute("aria-describedby")!)?.getAttribute("role")).toBe("alert");
  });
});

const groups = [{ id: "d1", label: "Mon", slots: [{ id: "a", label: "09:00" }, { id: "b", label: "09:30", disabled: true }, { id: "c", label: "10:00" }] }];
describe("SlotPicker", () => {
  it("is a radio group with one tab stop; arrows move and select, skipping disabled slots", () => {
    const onValueChange = vi.fn();
    render(<SlotPicker label="Pick a time" groups={groups} onValueChange={onValueChange} dir="ltr" />);
    const radios = screen.getAllByRole("radio");
    expect(screen.getByRole("radiogroup", { name: "Pick a time" })).toBeTruthy();
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    fireEvent.keyDown(radios[0]!, { key: "ArrowRight" });
    expect(onValueChange).toHaveBeenLastCalledWith("c");
    expect(radios[2]!.getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(radios[2]!, { key: "Home" });
    expect(onValueChange).toHaveBeenLastCalledWith("a");
  });
  it("arrow keys are reversed in RTL", () => {
    const onValueChange = vi.fn();
    render(<SlotPicker label="x" groups={groups} onValueChange={onValueChange} dir="rtl" />);
    fireEvent.keyDown(screen.getAllByRole("radio")[0]!, { key: "ArrowLeft" });
    expect(onValueChange).toHaveBeenLastCalledWith("c");
  });
  it("shows the caller's empty content when there are no slots", () => {
    render(<SlotPicker label="x" groups={[]} empty={<p>No times</p>} />);
    expect(screen.getByText("No times")).toBeTruthy();
  });
});

const labels: SignInLabels = { passport: "Sign in with Passport", or: "or", passwordHeading: "E-mail and password", email: "E-mail", password: "Password", submit: "Sign in", submitting: "Signing in", unavailable: "Unavailable", show: "Show", hide: "Hide", loading: "Loading", forgot: "Forgot?" };
describe("SignInShell", () => {
  it("shows only what the server allows", () => {
    const { rerender } = render(<SignInShell labels={labels} passport={{ available: true, onStart: () => {} }} local={{ enabled: false, onSubmit: async () => {} }} />);
    expect(screen.getByRole("button", { name: "Sign in with Passport" })).toBeTruthy();
    expect(screen.queryByLabelText("E-mail")).toBeNull();
    rerender(<SignInShell labels={labels} passport={{ available: false, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} />);
    expect(screen.queryByRole("button", { name: "Sign in with Passport" })).toBeNull();
    expect(screen.getByLabelText("E-mail")).toBeTruthy();
    rerender(<SignInShell labels={labels} passport={{ available: false, onStart: () => {} }} local={{ enabled: false, onSubmit: async () => {} }} />);
    expect(screen.getByRole("status").textContent).toBe("Unavailable");
  });
  it("submits trimmed credentials and shows a mapped error", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("x"));
    function Host() {
      const [err, setErr] = useState<{ code: string } | null>(null);
      return <SignInShell labels={labels} passport={{ available: false, onStart: () => {} }} error={err} errorText={(c: string | null | undefined) => `mapped:${c}`} local={{ enabled: true, onSubmit: async (v) => { try { await onSubmit(v); } catch { setErr({ code: "BAD" }); throw new Error(); } } }} />;
    }
    render(<Host />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: " a@b.c " } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(onSubmit).toHaveBeenCalledWith({ email: "a@b.c", password: "pw" });
    expect(screen.getByText("mapped:BAD")).toBeTruthy();
  });
  it("loading shows a status instead of a half form", () => {
    render(<SignInShell labels={labels} loading passport={{ available: true, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} />);
    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(screen.queryByLabelText("E-mail")).toBeNull();
  });
});

describe("AppShell", () => {
  it("has a skip link to main, a named navigation and a single main landmark", () => {
    render(<AppShell skipLabel="Skip" railLabel="Main" rail={<a href="/">Home</a>} header={<span>Top</span>} railState="collapsed">Content</AppShell>);
    expect(screen.getByRole("link", { name: "Skip" }).getAttribute("href")).toBe("#kui-main");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(document.querySelector(".kui-shell")!.getAttribute("data-rail")).toBe("collapsed");
  });
});

describe("card kit and shell (ported)", () => {
  it("Stat shows a dash and the unknown label for null, never 0", () => {
    render(<Card><CardLabel>Visits</CardLabel><Stat value={null} unknownLabel="Not available" /></Card>);
    expect(document.body.textContent).toContain("Not available");
    expect(document.body.textContent).not.toMatch(/\b0\b/);
  });
  it("command palette filter folds Arabic letters and ranks prefix matches first", () => {
    const run = () => {};
    const out = filterCommands([{ id: "1", label: "Open patients", run }, { id: "2", label: "Patients list", run }, { id: "3", label: "إحصائيات", run }], "patients");
    expect(out.map((c) => c.id)).toEqual(["2", "1"]);
    expect(filterCommands([{ id: "3", label: "إحصائيات", run }], "احصائيات")).toHaveLength(1);
  });
});
