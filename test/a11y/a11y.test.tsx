import { render } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { Button, Dialog, EmptyState, ErrorState, LoadingState, PhoneField, SelectField, FileField, DateTimeField, Toaster, Skeleton, StatusPill, TextField, Tabs, Table, Combobox } from "../../src/react";
import { createToastStore } from "../../src/toast/store";
import { BarChart, Donut, LineChart, Sparkline } from "../../src/charts/Charts";
import { AppShell, SignInShell, SlotPicker } from "../../src/patterns";
import { GuideViewer } from "../../src/guides";

/** Run axe over every component in LTR+light, RTL+dark and RTL+light. Colour contrast is checked separately on the tokens (scripts/check-contrast.mjs). */
async function violations(node: HTMLElement) {
  const r = await axe.run(node, { rules: { "color-contrast": { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`);
}

const Gallery = () => (
  <main>
    <h1>Gallery</h1>
    <Button>Save</Button>
    <Button variant="outline" size="sm">Cancel</Button>
    <Button size="icon" aria-label="Close"><svg viewBox="0 0 8 8" aria-hidden="true" /></Button>
    <Button loading loadingLabel="Saving">Save</Button>
    <StatusPill tone="success">Confirmed</StatusPill>
    <StatusPill tone="product">Clinic</StatusPill>
    <EmptyState title="No visits" description="Book one" action={<Button>Book</Button>} />
    <ErrorState title="Could not load" detail="req-1" action={<Button>Retry</Button>} />
    <LoadingState label="Loading" />
    <div aria-busy="true"><Skeleton style={{ width: 40 }} /></div>
    <TextField label="Name" description="As on ID" />
    <TextField label="Email" type="email" error="Invalid e-mail" required requiredMark="*" />
    <PhoneField label="Phone" />
    <FileField label="Report" description="PDF only" accept=".pdf" />
    <DateTimeField kind="datetime-local" />
    <Toaster store={(() => { const st = createToastStore(); st.show({ message: "Saved", tone: "success" }); return st; })()} />
    <BarChart title="Visits" categories={["a", "b"]} series={[{ id: "s", label: "Visits", values: [1, 2] }]} />
    <LineChart title="Trend" categories={["a", "b"]} series={[{ id: "s", label: "Trend", values: [1, 2] }]} showTable />
    <Donut title="Mix" slices={[{ id: "a", label: "Cash", value: 1 }]} />
    <Sparkline title="Spark" values={[1, 3, 2]} />
    <SelectField label="City" placeholder="Choose" options={[{ value: "c", label: "Cairo" }]} />
    <Tabs label="Sections" items={[{ id: "a", label: "Overview", panel: <p>A</p> }, { id: "b", label: "Notes", panel: <p>B</p>, disabled: true }]} />
    <Table caption="Patients" columns={[{ id: "n", header: "Name", rowHeader: true, sortable: true, sortValue: (r: { n: string }) => r.n, cell: (r) => r.n }]} rows={[{ n: "Mona" }, { n: "Adam" }]} getRowId={(r) => r.n} selection="multiple" selectAllLabel="Select all" selectRowLabel={(r) => `Select ${r.n}`} />
    <Combobox label="Town" clearLabel="Clear" defaultValue="a" options={[{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }]} />
    <GuideViewer guides={[{ guideId: "g.one", module: "m", personas: ["a"], deepLink: "/x", locales: { en: { title: "Guide one", status: "DRAFT", steps: [{ id: "s1", text: "Open **Board**" }] } } }]} locale="ar" labels={{ search: "Search guides", draft: "Draft", fallback: "English", needsFeature: "Feature", open: "Open", results: (n) => `${n} guides` }} />
    <SlotPicker label="Pick a time" groups={[{ id: "d", label: "Mon", slots: [{ id: "a", label: "09:00" }, { id: "b", label: "09:30", disabled: true }] }]} />
    <SignInShell labels={{ passport: "Passport", or: "or", passwordHeading: "Password sign-in", email: "E-mail", password: "Password", submit: "Sign in", submitting: "Signing in", unavailable: "n/a", show: "Show", hide: "Hide", loading: "Loading" }} passport={{ available: true, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} />
    <Dialog open={false} onOpenChange={() => {}} title="Dialog title" closeLabel="Close">content</Dialog>
  </main>
);

const cases: Array<[string, { dir: "ltr" | "rtl"; theme: "light" | "dark"; lang: string }]> = [
  ["ltr light", { dir: "ltr", theme: "light", lang: "en" }],
  ["rtl dark", { dir: "rtl", theme: "dark", lang: "ar" }],
  ["rtl light", { dir: "rtl", theme: "light", lang: "ar" }],
];

describe("accessibility (axe)", () => {
  afterEach(() => { document.documentElement.removeAttribute("dir"); document.documentElement.removeAttribute("data-theme"); document.documentElement.removeAttribute("lang"); });
  for (const [name, c] of cases) {
    it(`gallery has no violations: ${name}`, async () => {
      document.documentElement.setAttribute("dir", c.dir);
      document.documentElement.setAttribute("lang", c.lang);
      document.documentElement.setAttribute("data-theme", c.theme);
      const { container } = render(<Gallery />);
      expect(await violations(container)).toEqual([]);
    });
  }
});

describe("accessibility (axe): AppShell", () => {
  it("landmarks are valid", async () => {
    const { container } = render(<AppShell skipLabel="Skip" railLabel="Main" rail={<a href="/">Home</a>} header={<span>Top</span>}><h1>Page</h1></AppShell>);
    expect(await violations(container)).toEqual([]);
  });
});
