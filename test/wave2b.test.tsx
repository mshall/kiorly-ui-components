import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, act } from "@testing-library/react";
import { createTranslate, sharedStringKeys, sharedStrings } from "../src/strings";
import { createRegistry } from "../src/extensions";
import { KiorlyUIProvider, StatusPill, Dialog, Toaster, FileField, DateTimeField } from "../src/react";
import { SignInShell } from "../src/patterns";
import { createToastStore } from "../src/toast/store";
import { validateFiles, matchesAccept } from "../src/headless";
import { fromInputValue, toInputValue } from "../src/i18n";
import { buildLogo } from "../src/brand";
import { createDeployWatcher } from "../src/deploy/deploy-version";

describe("shared strings", () => {
  it("ar covers exactly the en keys", () => {
    expect(Object.keys(sharedStrings("ar")).sort()).toEqual(sharedStringKeys().sort());
  });
  it("override order: pack < plugin < provider < local", () => {
    const t = createTranslate("ar", { "common.close": "P" }, { "common.close": "Q" }, { "common.close": "R" });
    expect(t("common.close")).toBe("R");
    expect(createTranslate("ar", { "common.close": "P" }, { "common.close": "Q" })("common.close")).toBe("Q");
    expect(createTranslate("fr")("common.close")).toBe("Close");
  });
  it("plugin strings reach components; conflicting plugins throw", () => {
    const r = createRegistry();
    r.use({ name: "acme.words", strings: { en: { "common.close": "Shut" } } });
    render(<KiorlyUIProvider registry={r} lang="en"><Dialog open onOpenChange={() => {}} title="T">x</Dialog></KiorlyUIProvider>);
    expect(screen.getAllByLabelText("Shut").length).toBeGreaterThan(0);
    expect(() => r.use({ name: "acme.other", strings: { en: { "common.close": "Else" } } })).toThrow();
  });
  it("StatusPill and SignInShell default to the shared wording", () => {
    render(<KiorlyUIProvider lang="ar"><StatusPill status="PAID" /></KiorlyUIProvider>);
    expect(screen.getByText("مدفوع")).toBeTruthy();
    render(<KiorlyUIProvider lang="en"><SignInShell passport={{ available: true, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} error={{ code: "RATE_LIMITED" }} /></KiorlyUIProvider>);
    expect(screen.getByText("Too many sign-in attempts. Try again in a minute.")).toBeTruthy();
  });
});

describe("toast", () => {
  it("replaces by id, caps, announces by tone", () => {
    const s = createToastStore(2);
    s.show({ id: "a", message: "one" }); s.show({ id: "a", message: "two" }); s.show({ message: "3" }); s.show({ message: "4", tone: "danger" });
    expect(s.getAll().map((x) => x.message)).toEqual(["3", "4"]);
    render(<Toaster store={s} />);
    expect(screen.getByRole("alert").textContent).toContain("4");
    act(() => s.clear());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("file", () => {
  const f = (name: string, size: number, type: string) => ({ name, size, type });
  it("validates type, size and count", () => {
    expect(matchesAccept(f("a.PDF", 1, ""), ".pdf")).toBe(true);
    const r = validateFiles([f("a.png", 5, "image/png"), f("b.exe", 5, ""), f("c.png", 500, "image/png"), f("d.png", 5, "image/png")], { accept: "image/*", maxSizeBytes: 100, maxFiles: 1 });
    expect(r.accepted.map((x) => x.name)).toEqual(["a.png"]);
    expect(r.rejected.map((x) => x.reason)).toEqual(["wrongType", "tooLarge", "tooMany"]);
  });
  it("FileField shows rejection wording and keeps accepted", () => {
    const on = vi.fn();
    render(<KiorlyUIProvider lang="en"><FileField label="Doc" accept=".pdf" onFilesChange={on} /></KiorlyUIProvider>);
    const input = screen.getByLabelText("Doc") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["x"], "a.txt", { type: "text/plain" })] } });
    expect(screen.getByText("This file type is not accepted.")).toBeTruthy();
    fireEvent.change(input, { target: { files: [new File(["x"], "a.pdf", { type: "application/pdf" })] } });
    expect(on).toHaveBeenCalled();
    expect(screen.getByText("a.pdf")).toBeTruthy();
  });
});

describe("datetime, brand, deploy", () => {
  it("round-trips and rejects rollover", () => {
    const d = fromInputValue("2026-12-20T09:30", "datetime-local")!;
    expect(toInputValue(d, "datetime-local")).toBe("2026-12-20T09:30");
    expect(fromInputValue("2026-02-31", "date")).toBeNull();
    expect(fromInputValue("25:00", "time")).toBeNull();
  });
  it("DateTimeField labels from the pack", () => {
    render(<KiorlyUIProvider lang="ar"><DateTimeField kind="time" /></KiorlyUIProvider>);
    expect(screen.getByLabelText("الوقت")).toBeTruthy();
  });
  it("logo model resolves", () => { expect(buildLogo({ product: "clinic" as never, theme: "light", variant: "full", size: "md", lang: "en" }).pieces.length).toBeGreaterThan(0); });
  it("deploy watcher reports a newer build once", async () => {
    const w = createDeployWatcher({ clientBuildId: "a1", fetchManifest: async () => ({ buildId: "b2" }) });
    await w.check("start");
    expect(w.getPending()).toBe("b2");
    w.dismiss();
    expect(w.getPending()).toBeNull();
  });
});
