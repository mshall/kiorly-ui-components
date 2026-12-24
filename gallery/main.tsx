import { createRoot } from "react-dom/client";
import { applyTheme } from "../src/core";
import { Button, Dialog, EmptyState, ErrorState, KiorlyUIProvider, LoadingState, PhoneField, SelectField, StatusPill, TextField, FileField, DateTimeField, Tabs, Table, Combobox } from "../src/react";
import { SignInShell, SlotPicker } from "../src/patterns";
import { BarChart, LineChart, Donut } from "../src/charts/Charts";

// Static, deterministic gallery for visual regression: no network, no fonts, no clock, no animation. ?dir=rtl|ltr &theme=light|dark
const q = new URLSearchParams(location.search);
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const lang = dir === "rtl" ? "ar" : "en";
applyTheme(document.documentElement, { dir, theme, lang });

const Section = ({ id, children }: { id: string; children: React.ReactNode }) => <section id={id} data-vr style={{ padding: 16, maxInlineSize: 520 }}>{children}</section>;

createRoot(document.getElementById("root")!).render(
  <KiorlyUIProvider lang={lang}>
    <Section id="buttons"><Button>Save</Button> <Button variant="outline">Cancel</Button> <Button size="sm">Small</Button> <Button loading>Saving</Button> <Button disabled>Disabled</Button></Section>
    <Section id="pills"><StatusPill status="CONFIRMED" /> <StatusPill status="PENDING" /> <StatusPill status="CANCELLED" /> <StatusPill tone="product">Clinic</StatusPill></Section>
    <Section id="states"><EmptyState description="Nothing to show" /><ErrorState detail="req-1" /><LoadingState /></Section>
    <Section id="fields"><TextField label="Name" description="As on ID" /><TextField label="E-mail" type="email" error="Invalid e-mail" /><PhoneField label="Phone" /><SelectField label="City" placeholder="Choose" options={[{ value: "c", label: "Cairo" }]} /><DateTimeField kind="date" defaultValue="2026-12-20" /><FileField label="Report" description="PDF only" accept=".pdf" /></Section>
    <Section id="slots"><SlotPicker label="Pick a time" groups={[{ id: "d", label: "Mon", slots: [{ id: "a", label: "09:00" }, { id: "b", label: "09:30", disabled: true }, { id: "c", label: "10:00" }] }]} /></Section>
    <Section id="tabs"><Tabs label="Visit sections" items={[{ id: "a", label: "Overview", panel: <p>Overview panel</p> }, { id: "b", label: "Notes", panel: <p>Notes panel</p>, endAddon: <span>3</span> }, { id: "c", label: "Labs", panel: <p>Labs panel</p>, disabled: true }]} /></Section>
    <Section id="table"><Table caption="Patients" columns={[{ id: "n", header: "Name", rowHeader: true, sortable: true, sortValue: (r: { n: string; a: number }) => r.n, cell: (r) => r.n }, { id: "a", header: "Age", numeric: true, sortable: true, sortValue: (r) => r.a, cell: (r) => r.a }]} rows={[{ n: "Mona", a: 34 }, { n: "Adam", a: 9 }]} getRowId={(r) => r.n} selection="multiple" selectAllLabel="Select all" selectRowLabel={(r) => `Select ${r.n}`} defaultSort={{ columnId: "n", direction: "ascending" }} defaultSelectedIds={["Mona"]} /></Section>
    <Section id="combobox"><Combobox label="City" description="Type to search" clearLabel="Clear" defaultValue="cairo" options={[{ value: "cairo", label: "Cairo" }, { value: "alex", label: "Alexandria" }]} /></Section>
    <Section id="charts"><BarChart title="Visits" categories={["Mon", "Tue"]} series={[{ id: "a", label: "Seen", values: [4, 6] }, { id: "b", label: "Booked", values: [5, 3] }, { id: "c", label: "Cancelled", values: [1, 2] }]} /><LineChart title="Trend" categories={["Mon", "Tue", "Wed"]} series={[{ id: "a", label: "Seen", values: [4, 6, 5] }, { id: "b", label: "Booked", values: [5, 3, 6] }, { id: "c", label: "Cancelled", values: [1, 2, 1] }]} /><Donut title="Mix" slices={[{ id: "a", label: "Clinic", value: 5 }, { id: "b", label: "Lab", value: 3 }, { id: "c", label: "Dental", value: 2 }]} /></Section>
    <Section id="signin"><SignInShell passport={{ available: true, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} error={{ code: "RATE_LIMITED" }} /></Section>
    <Dialog open onOpenChange={() => {}} title="Dialog title">Dialog content</Dialog>
  </KiorlyUIProvider>,
);
