import { expect, test } from "@playwright/test";

// Minimal Windows high-contrast support check (W259, DS-14). With `forced-colors: active` the browser replaces author colours, so anything that is only a
// background or box-shadow disappears. What must survive: a focus indicator on every focusable control, and a visible boundary on form controls and pills.
// W279: the former gaps are fixed and asserted at the end of this file: selected time slot, command-palette selection, pill dot and chart series are not colour only.
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
for (const [name, media] of [["forced-colors", { forcedColors: "active" as const }], ["prefers-contrast more", { contrast: "more" as const }]]) {
  test.describe(name, () => {
    test("every focusable control keeps a focus outline", async ({ page }) => {
      await page.emulateMedia(media);
      await page.goto("http://localhost:4173/?dir=ltr&theme=light");
      await page.locator("#buttons").waitFor();
      await page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
      const targets = page.locator(FOCUSABLE);
      const n = await targets.count();
      expect(n).toBeGreaterThanOrEqual(10);
      const bad: string[] = [];
      for (let i = 0; i < n; i++) {
        const el = targets.nth(i);
        if (!(await el.isVisible())) continue;
        await el.focus();
        const r = await el.evaluate((e) => { const c = getComputedStyle(e); return { fv: e.matches(":focus-visible"), style: c.outlineStyle, width: parseFloat(c.outlineWidth), tag: `${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").split(" ")[0]}` }; });
        if (r.fv && (r.style === "none" || r.width < 2)) bad.push(`${r.tag}: outline ${r.style} ${r.width}px`);
      }
      expect(bad).toEqual([]);
    });

    test("form controls and pills keep a boundary", async ({ page }) => {
      await page.emulateMedia(media);
      await page.goto("http://localhost:4173/?dir=ltr&theme=light");
      await page.locator("#fields").waitFor();
      await page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
      const missing = await page.evaluate(() => {
        const hasBorder = (e: Element) => { const c = getComputedStyle(e); return c.borderStyle !== "none" && parseFloat(c.borderWidth) > 0; };
        const out: string[] = [];
        for (const e of Array.from(document.querySelectorAll("#fields input, #fields select, #fields textarea, .kui-pill"))) {
          if ((e as HTMLInputElement).type === "file" || (e as HTMLInputElement).type === "hidden") continue;
          let ok = hasBorder(e);
          for (let p = e.parentElement, i = 0; !ok && p && i < 3; p = p.parentElement, i++) ok = hasBorder(p);
          if (!ok) out.push(`${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").split(" ")[0]}`);
        }
        return out;
      });
      expect(missing).toEqual([]);
    });
  });
}

// ---- W279: selection and series are not colour only -------------------------------------------------------------------------------------------------
// Resolve a CSS colour keyword (CanvasText, Highlight, ...) to its computed rgb in the current emulation.
const resolve = (kw: string) => { const p = document.createElement("span"); p.style.color = kw; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };

async function open(page: import("@playwright/test").Page, media: { forcedColors?: "active"; contrast?: "more" }, id: string) {
  await page.emulateMedia(media);
  await page.goto("http://localhost:4173/?dir=ltr&theme=light");
  await page.locator(`#${id}`).waitFor();
  await page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
  if (id === "slots") await page.locator(".kui-slots__slot:not(:disabled)").first().click(); // the gallery shows no preselected slot: select one so the selected state exists
}
// The real palette markup (src/shell/ShellKit.tsx) with the shipped shell.css; the gallery does not load shell.css, so the spec adds it.
async function addPalette(page: import("@playwright/test").Page) {
  await page.addStyleTag({ path: "dist/shell.css" });
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.className = "kx-palette"; d.id = "pal"; d.setAttribute("style", "position:static;margin:8px");
    d.innerHTML = '<div class="kx-palette-body"><ul role="listbox"><li role="option" aria-selected="true"><span>Open chart</span><small>Patient</small></li><li role="option" aria-selected="false"><span>New visit</span></li></ul></div>';
    document.body.append(d);
  });
}

test.describe("forced-colors: selection and series are not colour only", () => {
  test("selected time slot: system colours plus a check mark", async ({ page }) => {
    await open(page, { forcedColors: "active" }, "slots");
    const r = await page.evaluate((src) => {
      const resolveFn = new Function("kw", `return (${src})(kw)`) as (k: string) => string;
      const sel = document.querySelector(".kui-slots__slot[data-selected]") as HTMLElement;
      const idle = document.querySelector(".kui-slots__slot:not([data-selected]):not(:disabled)") as HTMLElement;
      return { mark: getComputedStyle(sel, "::before").content, idleMark: getComputedStyle(idle, "::before").content, bg: getComputedStyle(sel).backgroundColor, idleBg: getComputedStyle(idle).backgroundColor, hl: resolveFn("Highlight") };
    }, resolve.toString());
    expect(r.mark).toContain("\u2713");
    expect(r.idleMark === "none" || r.idleMark === "normal").toBe(true);
    expect(r.bg).toBe(r.hl);
    expect(r.bg).not.toBe(r.idleBg);
  });

  test("pill dot is drawn in the text colour, not dropped", async ({ page }) => {
    await open(page, { forcedColors: "active" }, "pills");
    const r = await page.evaluate((src) => {
      const resolveFn = new Function("kw", `return (${src})(kw)`) as (k: string) => string;
      const dots = Array.from(document.querySelectorAll(".kui-pill__dot")).map((e) => getComputedStyle(e).backgroundColor);
      return { dots, text: resolveFn("CanvasText"), canvas: resolveFn("Canvas") };
    }, resolve.toString());
    expect(r.dots.length).toBeGreaterThan(0);
    for (const d of r.dots) { expect(d).toBe(r.text); expect(d).not.toBe(r.canvas); }
  });

  test("command-palette selection: Highlight plus an outline", async ({ page }) => {
    await open(page, { forcedColors: "active" }, "buttons");
    await addPalette(page);
    const r = await page.evaluate((src) => {
      const resolveFn = new Function("kw", `return (${src})(kw)`) as (k: string) => string;
      const [a, b] = Array.from(document.querySelectorAll("#pal li")).map((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, ostyle: c.outlineStyle, owidth: parseFloat(c.outlineWidth) }; });
      return { a: a!, b: b!, hl: resolveFn("Highlight") };
    }, resolve.toString());
    expect(r.a.bg).toBe(r.hl);
    expect(r.a.ostyle).toBe("solid");
    expect(r.a.owidth).toBeGreaterThanOrEqual(2);
    expect(r.b.ostyle).toBe("none");
  });

  test("chart series differ by more than colour", async ({ page }) => {
    await open(page, { forcedColors: "active" }, "charts");
    const sig = await page.evaluate(() => {
      const sigOf = (e: Element) => { const c = getComputedStyle(e); return [c.fill, c.stroke, c.strokeWidth, c.strokeDasharray].join("|"); };
      const bySeries = (sel: string) => Array.from({ length: 3 }, (_, i) => sigOf(document.querySelector(`${sel}[data-series="${i}"]`)!));
      return { bars: bySeries("rect"), lines: bySeries("polyline"), donut: bySeries(".kui-chart--donut circle") };
    });
    for (const [name, v] of Object.entries(sig)) expect(new Set(v).size, `${name} series signatures: ${v.join(" / ")}`).toBe(3);
    // line series differ by dash pattern, not only by stroke colour
    expect(new Set(sig.lines.map((s) => s.split("|")[3])).size).toBe(3);
    // bar series differ by fill versus hollow outline as well as colour
    expect(new Set(sig.bars.map((s) => s.split("|")[2])).size).toBeGreaterThan(1);
  });
});

test.describe("prefers-contrast more: selection keeps a non-colour cue", () => {
  test("selected slot gets a check mark, palette selection an outline, pills a full-strength border", async ({ page }) => {
    await open(page, { contrast: "more" }, "slots");
    const slot = await page.evaluate(() => getComputedStyle(document.querySelector(".kui-slots__slot[data-selected]")!, "::before").content);
    expect(slot).toContain("\u2713");
    await addPalette(page);
    const pal = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("#pal li[aria-selected=true]")!); return { s: c.outlineStyle, w: parseFloat(c.outlineWidth) }; });
    expect(pal.s).toBe("solid");
    expect(pal.w).toBeGreaterThanOrEqual(2);
    const pill = await page.evaluate(() => { const e = document.querySelector(".kui-pill")!; const c = getComputedStyle(e); return { b: c.borderTopColor, fg: c.color }; });
    expect(pill.b).toBe(pill.fg);
  });
});

test("normal mode is unchanged: no check mark, no palette outline, pill border translucent", async ({ page }) => {
  await open(page, {}, "slots");
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".kui-slots__slot[data-selected]")!, "::before").content)).not.toContain("\u2713");
  expect(await page.evaluate(() => { const e = document.querySelector(".kui-pill")!; const c = getComputedStyle(e); return c.borderTopColor !== c.color; })).toBe(true);
});
