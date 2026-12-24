import { createRoot } from "react-dom/client";
import { applyTheme } from "../src/core";
import { Button, Dialog, EmptyState, KiorlyUIProvider, StatusPill, TextField } from "../src/react";
import { AppShell } from "../src/patterns";

// Fixture for the clinical-orientation guard (W259, DS-11). Clinical laterality (left/right limb, tooth quadrant) and imaging orientation (radiological
// convention) must never be mirrored in RTL. Content that carries it is tagged `data-clinical-orientation` and declares `dir="ltr"`; the shared components
// may place it in their slots but must not flip, rotate or re-order it. `?bad=1` adds one element that IS flipped (marked AND `data-flip-rtl` inside a button)
// so the spec can prove the guard is not vacuous. ?dir=rtl|ltr
const q = new URLSearchParams(location.search);
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
applyTheme(document.documentElement, { dir, theme: "light", lang: dir === "rtl" ? "ar" : "en" });
const Mark = ({ id, children }: { id: string; children: React.ReactNode }) => <span data-clinical-orientation={id} dir="ltr">{children}</span>;

createRoot(document.getElementById("root")!).render(
  <KiorlyUIProvider lang={dir === "rtl" ? "ar" : "en"}>
    <AppShell rail={<Mark id="rail-slot">R | L</Mark>} header={<span>Header</span>}>
      <section id="slots">
        <Button><Mark id="button-slot">Left 12</Mark></Button>
        <StatusPill tone="info"><Mark id="pill-slot">Tooth 18 | 28</Mark></StatusPill>
        <EmptyState description={<Mark id="empty-slot">Right eye (OD)</Mark>} />
        <TextField label={<Mark id="label-slot">Left knee</Mark>} />
        <div data-imaging data-clinical-orientation="imaging-viewport" dir="ltr" style={{ inlineSize: 160, blockSize: 90 }}>
          <svg width="160" height="90" role="img" aria-label="Orientation fixture"><text x="4" y="40">R</text><text x="140" y="40">L</text></svg>
        </div>
        {q.get("bad") === "1" ? <Button><span data-flip-rtl data-clinical-orientation="seeded-flip" dir="ltr">Arrow</span></Button> : null}
      </section>
    </AppShell>
    <Dialog open onOpenChange={() => {}} title="Dialog"><Mark id="dialog-slot">Left 12</Mark></Dialog>
  </KiorlyUIProvider>,
);
