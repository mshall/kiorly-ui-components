import { createRoot } from "react-dom/client";
import { applyTheme } from "../src/core";
import { Button, Dialog, EmptyState, ErrorState, KiorlyUIProvider, LoadingState, PhoneField, SelectField, StatusPill, TextField, FileField, DateTimeField } from "../src/react";
import { SignInShell, SlotPicker } from "../src/patterns";

// The modal dialog is rendered ONLY with ?dialog (its backdrop would otherwise grey every other section).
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
    <Section id="signin"><SignInShell passport={{ available: true, onStart: () => {} }} local={{ enabled: true, onSubmit: async () => {} }} error={{ code: "RATE_LIMITED" }} /></Section>
    {q.has("dialog") ? <Dialog open onOpenChange={() => {}} title="Dialog title">Dialog content</Dialog> : null}
  </KiorlyUIProvider>,
);
