import { render } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it } from "vitest";
import { Button, EmptyState, ErrorState, LoadingState, PhoneField, Skeleton, StatusPill, TextField } from "../../src/react";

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
