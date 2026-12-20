import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BarChart, Donut, LineChart, Sparkline } from "../src/charts/Charts";
import { KiorlyUIProvider } from "../src/react";

const cats = ["Sat", "Sun", "Mon"];
const series = [{ id: "a", label: "Visits", values: [3, 5, 2] }, { id: "b", label: "Paid", values: [1, 4, 2] }];

describe("charts", () => {
  it("BarChart exposes name, legend and a data table", () => {
    render(<BarChart title="Weekly visits" categories={cats} series={series} />);
    expect(screen.getByRole("img", { name: "Weekly visits" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "Weekly visits" })).toBeTruthy();
    expect(screen.getAllByText("Paid").length).toBeGreaterThan(1);
  });
  it("LineChart in RTL reverses the x axis", () => {
    const x = (dir: "ltr" | "rtl") => { const { container, unmount } = render(<KiorlyUIProvider dir={dir}><LineChart title="t" categories={cats} series={[series[0]!]} /></KiorlyUIProvider>); const p = container.querySelector("polyline")!.getAttribute("points")!.split(" ")[0]!.split(",")[0]; unmount(); return Number(p); };
    expect(x("rtl")).toBeGreaterThan(x("ltr"));
  });
  it("Sparkline and empty states have words", () => {
    render(<KiorlyUIProvider lang="ar"><Sparkline title="ترند" values={[]} /></KiorlyUIProvider>);
    expect(screen.getByRole("img", { name: "ترند: لا توجد بيانات" })).toBeTruthy();
  });
  it("Donut lists label, value and percent", () => {
    render(<Donut title="Mix" slices={[{ id: "a", label: "Cash", value: 1 }, { id: "b", label: "Card", value: 3 }]} />);
    expect(screen.getByText(/Card: 3 \(75%\)/)).toBeTruthy();
  });
});
