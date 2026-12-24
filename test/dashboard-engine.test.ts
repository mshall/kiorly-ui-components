/* G01 guard (S04-R050, S04-R051): presentation presets and personal layouts never change privileges and never hide required warnings.
   A "preset" here is any dashboard template or saved layout. The engine is the single place that decides what is shown, so these tests
   fail if eligibility ever stops being decided by capabilities alone or a mandatory widget can be hidden or dropped. Synthetic data only. */
import { describe, expect, it } from "vitest";
import {
  add, addable, createRegistry, defaultLayout, remove, resolveLayout, visible,
  type DashboardTemplate, type Eligibility, type WidgetDefinition,
} from "../src/dashboard/dashboard-engine";

const def = (typeId: string, extra: Partial<WidgetDefinition> = {}): WidgetDefinition => ({
  typeId, version: 1, titleKey: `t.${typeId}`, category: "today", supportedContexts: ["clinic"], requiredCapabilities: [], allowedSizes: ["s", "m"], defaultSize: "s", ...extra,
});
const registry = createRegistry([
  def("queue"),
  def("allergy-alert", { mandatory: true, category: "safety" }),
  def("payment-review", { requiredCapabilities: ["money"], mandatory: true }),
  def("revenue", { requiredCapabilities: ["money"] }),
  def("salaries", { requiredCapabilities: ["hr"] }),
  def("chart", { options: { range: ["7d", "30d"] } }),
]);
const who = (...capabilities: string[]): Eligibility => ({ context: "clinic", capabilities: new Set(capabilities) });
const ids = (l: ReturnType<typeof defaultLayout>) => visible(l, "wide").map((x) => x.typeId);

// the three presentation presets are plain templates over the same registry
const preset = (name: string, widgets: string[]): DashboardTemplate => ({ templateId: `preset-${name}`, version: 1, dashboardId: "home", widgets: widgets.map((typeId) => ({ typeId })) });
const ESSENTIAL = preset("essential", ["queue"]);
const PROFESSIONAL = preset("professional", ["queue", "revenue", "chart"]);
const ADVANCED = preset("advanced", ["queue", "revenue", "chart", "salaries"]);

describe("presets never change privileges (S04-R050)", () => {
  it("every preset shows exactly the widgets the person is eligible for, never one that needs a capability they lack", () => {
    for (const t of [ESSENTIAL, PROFESSIONAL, ADVANCED]) {
      const plain = ids(defaultLayout(registry, t, who()));
      expect(plain, t.templateId).not.toContain("revenue");
      expect(plain, t.templateId).not.toContain("salaries");
      expect(ids(defaultLayout(registry, t, who("money")))).not.toContain("salaries");
    }
    expect(ids(defaultLayout(registry, ADVANCED, who("money", "hr")))).toEqual(expect.arrayContaining(["revenue", "salaries"]));
  });

  it("a saved layout that lists a widget the person may not see is cleaned, and says so", () => {
    const saved = defaultLayout(registry, ADVANCED, who("money", "hr"));
    const { layout, notices } = resolveLayout(registry, ADVANCED, who(), saved);
    expect(ids(layout)).not.toContain("revenue");
    expect(ids(layout)).not.toContain("salaries");
    expect(notices).toContain("dropped-unavailable");
  });

  it("a role change takes effect on the next resolve: a lost capability removes the widget, a gained one does not add it behind the person's back", () => {
    const asManager = defaultLayout(registry, PROFESSIONAL, who("money"));
    expect(ids(asManager)).toContain("revenue");
    expect(ids(resolveLayout(registry, PROFESSIONAL, who(), asManager).layout)).not.toContain("revenue");
    const asNurse = defaultLayout(registry, PROFESSIONAL, who());
    expect(ids(resolveLayout(registry, PROFESSIONAL, who("money"), asNurse).layout)).not.toContain("revenue");
  });

  it("the add gallery and add() never offer or add an ineligible widget", () => {
    const layout = defaultLayout(registry, ESSENTIAL, who());
    expect(addable(registry, who(), layout).map((d) => d.typeId)).not.toEqual(expect.arrayContaining(["revenue"]));
    expect(add(registry, who(), layout, "revenue")).toBe(layout);
    expect(add(registry, who(), layout, "salaries")).toBe(layout);
  });

  it("a widget for another context is never shown", () => {
    const r = createRegistry([def("queue"), def("kiosk", { supportedContexts: ["kiosk"] })]);
    const t = preset("x", ["queue", "kiosk"]);
    expect(ids(defaultLayout(r, t, who()))).toEqual(["queue"]);
  });
});

describe("presets never hide required warnings (S04-R051)", () => {
  it("a mandatory widget is in every preset's default layout even when the template does not list it", () => {
    for (const t of [ESSENTIAL, PROFESSIONAL, ADVANCED]) expect(ids(defaultLayout(registry, t, who())), t.templateId).toContain("allergy-alert");
  });

  it("a saved layout that hides or omits a mandatory widget still shows it", () => {
    const base = defaultLayout(registry, ESSENTIAL, who());
    const hidden = { ...base, instances: base.instances.map((x) => (x.typeId === "allergy-alert" ? { ...x, hidden: true } : x)) };
    expect(ids(resolveLayout(registry, ESSENTIAL, who(), hidden).layout)).toContain("allergy-alert");
    const omitted = { ...base, instances: base.instances.filter((x) => x.typeId !== "allergy-alert") };
    expect(ids(resolveLayout(registry, ESSENTIAL, who(), omitted).layout)).toContain("allergy-alert");
  });

  it("remove() leaves a mandatory widget in place and hides an ordinary one", () => {
    const layout = defaultLayout(registry, PROFESSIONAL, who("money"));
    const warn = layout.instances.find((x) => x.typeId === "allergy-alert")!;
    const chart = layout.instances.find((x) => x.typeId === "chart")!;
    expect(remove(registry, PROFESSIONAL, layout, warn.instanceId)).toBe(layout);
    expect(ids({ ...layout, ...remove(registry, PROFESSIONAL, layout, chart.instanceId) })).not.toContain("chart");
  });

  it("a template can pin an extra widget as mandatory and it then cannot be hidden either", () => {
    const pinned: DashboardTemplate = { ...ESSENTIAL, mandatory: ["queue"] };
    const layout = defaultLayout(registry, pinned, who());
    const q = layout.instances.find((x) => x.typeId === "queue")!;
    expect(remove(registry, pinned, layout, q.instanceId)).toBe(layout);
  });

  it("a mandatory widget the person is not eligible for is not forced on them", () => {
    expect(ids(defaultLayout(registry, ESSENTIAL, who()))).not.toContain("payment-review");
    expect(ids(defaultLayout(registry, ESSENTIAL, who("money")))).toContain("payment-review");
  });

  it("a layout carries only allowed option values: nothing else, such as record data, survives a resolve", () => {
    const base = defaultLayout(registry, PROFESSIONAL, who("money"));
    const dirty = { ...base, instances: base.instances.map((x) => (x.typeId === "chart" ? { ...x, options: { range: "patient-name", note: "Synthetic" } } : x)) };
    const chart = resolveLayout(registry, PROFESSIONAL, who("money"), dirty).layout.instances.find((x) => x.typeId === "chart")!;
    expect(chart.options).toEqual({ range: "7d" });
  });
});
