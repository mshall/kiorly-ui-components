import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GuideViewer, guideBlockFor, guidesForPersonas, inlineSegments, isRtlGuideLocale, safeDeepLink, searchGuides, toGuideLocale, type Guide } from "../src/guides";

const mk = (guideId: string, personas: string[], extra: Partial<Guide> = {}): Guide => ({
  guideId, module: "front-desk", personas, deepLink: "/front-desk/board",
  locales: {
    en: { title: `Title ${guideId}`, status: "REVIEWED", steps: [{ id: "a", text: "Open **Board** now" }, { id: "b", text: "Check in" }] },
    ar: { title: `عنوان ${guideId}`, status: "DRAFT", steps: [{ id: "a", text: "افتح **اللوحة**" }] },
  },
  ...extra,
});
const guides = [mk("b.two", ["receptionist"]), mk("a.one", ["physician"]), mk("c.three", ["cashier"], { gates: [{ type: "flag", key: "x" }], locales: { en: { title: "Only English", status: "REVIEWED", steps: [{ id: "a", text: "s" }] } } })];
const labels = { search: "Search", draft: "Draft", fallback: "English fallback", needsFeature: "Needs feature", open: "Open screen", results: (n: number) => `${n} results`, empty: "None" };

describe("guide model", () => {
  it("maps language to a supported locale with RTL for Arabic only", () => {
    expect(toGuideLocale("ar-EG")).toBe("ar");
    expect(toGuideLocale("de")).toBe("en");
    expect(toGuideLocale(undefined)).toBe("en");
    expect(toGuideLocale("fr", ["en", "ar"])).toBe("en");
    expect(isRtlGuideLocale("ar")).toBe(true);
    expect(isRtlGuideLocale("es")).toBe(false);
  });
  it("filters by personas: null sees all, empty sees none, sorted by id", () => {
    expect(guidesForPersonas(guides, null).map((g) => g.guideId)).toEqual(["a.one", "b.two", "c.three"]);
    expect(guidesForPersonas(guides, [])).toHaveLength(0);
    expect(guidesForPersonas(guides, ["cashier", "receptionist"]).map((g) => g.guideId)).toEqual(["b.two", "c.three"]);
  });
  it("falls back to English and searches in the chosen locale", () => {
    expect(guideBlockFor(guides[2]!, "fr")?.usedLocale).toBe("en");
    expect(guideBlockFor({ ...guides[0]!, locales: {} }, "en")).toBeNull();
    expect(searchGuides(guides, "عنوان", "ar").map((g) => g.guideId)).toContain("b.two");
    expect(searchGuides(guides, "zzzz", "en")).toHaveLength(0);
    expect(searchGuides(guides, "  ", "en")).toHaveLength(3);
  });
  it("accepts only in-app deep links", () => {
    for (const bad of ["https://evil.test/x", "//evil.test", "javascript:alert(1)", "/a\\b", "", undefined]) expect(safeDeepLink(bad)).toBeNull();
    expect(safeDeepLink("/front-desk/board")).toBe("/front-desk/board");
  });
  it("splits bold markers without injecting HTML", () => {
    expect(inlineSegments("Open **Board** now <b>x</b>")).toEqual([{ text: "Open ", bold: false }, { text: "Board", bold: true }, { text: " now <b>x</b>", bold: false }]);
  });
});

describe("GuideViewer", () => {
  it("renders only the allowed guides, RTL Arabic, draft and fallback badges, and the in-app link", () => {
    const { container } = render(<GuideViewer guides={guides} locale="ar" labels={labels} allowedPersonas={["receptionist", "cashier"]} />);
    expect(screen.getByRole("status").textContent).toBe("2 results");
    expect(screen.queryByTestId("kui-guide-a.one")).toBeNull();
    const ar = container.querySelector("[data-testid='kui-guide-b.two'] [dir]")!;
    expect(ar.getAttribute("dir")).toBe("rtl");
    expect(ar.getAttribute("lang")).toBe("ar");
    expect(ar.querySelector("[data-kind='draft']")).not.toBeNull();
    const en = container.querySelector("[data-testid='kui-guide-c.three'] [dir]")!;
    expect(en.getAttribute("dir")).toBe("ltr");
    expect(en.querySelector("[data-kind='fallback']")).not.toBeNull();
    expect(en.querySelector("[data-kind='gated']")).not.toBeNull();
    expect(container.querySelector("[data-testid='kui-guide-open-b.two'] a")!.getAttribute("href")).toBe("/front-desk/board");
    expect(container.querySelector("strong")).not.toBeNull();
  });
  it("searches, shows the empty text, and renders nothing when no guide is allowed", () => {
    const { container, rerender } = render(<GuideViewer guides={guides} locale="en" labels={labels} />);
    fireEvent.change(screen.getByTestId("kui-guides-search"), { target: { value: "zzzz" } });
    expect(screen.getByText("None")).toBeTruthy();
    rerender(<GuideViewer guides={guides} locale="en" labels={labels} allowedPersonas={[]} />);
    expect(container.innerHTML).toBe("");
  });
  it("uses renderLink for the product router and never offers an unsafe link", () => {
    const bad = [mk("x.bad", ["a"], { deepLink: "https://evil.test" }), mk("x.ok", ["a"])];
    const { container } = render(<GuideViewer guides={bad} locale="en" labels={labels} renderLink={(href, text) => <button data-href={href}>{text}</button>} />);
    expect(container.querySelector("[data-testid='kui-guide-open-x.ok'] button")!.getAttribute("data-href")).toBe("/front-desk/board");
    expect(container.querySelector("[data-testid='kui-guide-open-x.bad']")).toBeNull();
  });
});
