import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button, EmptyState, ErrorState, KiorlyUIProvider, LoadingState, PhoneField, Skeleton, StatusPill, TextField } from "../src/react";
import { createRegistry } from "../src/extensions";
import { useField } from "../src/headless";

describe("Button", () => {
  it("is a real button, type=button by default, with variant and size data attributes", () => {
    render(<Button variant="danger" size="lg">Delete</Button>);
    const b = screen.getByRole("button", { name: "Delete" });
    expect(b.tagName).toBe("BUTTON");
    expect(b).toHaveProperty("type", "button");
    expect(b.dataset.variant).toBe("danger");
    expect(b.dataset.size).toBe("lg");
  });
  it("loading keeps focus, blocks clicks and announces the caller's label", () => {
    const onClick = vi.fn();
    render(<Button loading loadingLabel="Saving" onClick={onClick}>Save</Button>);
    const b = screen.getByRole("button");
    expect(b.getAttribute("aria-busy")).toBe("true");
    expect(b.getAttribute("aria-disabled")).toBe("true");
    expect(b).toHaveProperty("disabled", false);
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Saving");
  });
  it("calls onClick when idle and forwards ref", () => {
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref} onClick={onClick}>Go</Button>);
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
    expect(ref.current?.tagName).toBe("BUTTON");
  });
  it("asChild renders the child element and merges class, handlers and ref", () => {
    const onClick = vi.fn();
    const childClick = vi.fn();
    render(<Button asChild variant="outline" onClick={onClick}><a href="#x" className="mine" onClick={childClick}>Link</a></Button>);
    const a = screen.getByRole("link", { name: "Link" });
    expect(a.className).toContain("kui-button");
    expect(a.className).toContain("mine");
    expect(a.dataset.variant).toBe("outline");
    fireEvent.click(a);
    expect(childClick).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();
  });
  it("icon slots and class slots", () => {
    render(<Button startIcon={<svg data-testid="i" />} classNames={{ root: "r", label: "l" }}>Text</Button>);
    expect(screen.getByTestId("i").parentElement?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button").className).toContain("r");
    expect(screen.getByText("Text").className).toContain("l");
  });
  it("registered variants and provider defaults apply, call-site props win", () => {
    const registry = createRegistry().use({ name: "clinic.ui", variants: { Button: { pulse: { className: "clinic-pulse", attrs: { "data-x": "1" } } } }, defaults: { Button: { size: "sm" } } });
    render(
      <KiorlyUIProvider registry={registry} defaults={{ Button: { fullWidth: true } }}>
        <Button variant="pulse">A</Button>
        <Button size="lg">B</Button>
      </KiorlyUIProvider>,
    );
    const [a, b] = screen.getAllByRole("button");
    expect(a!.className).toContain("clinic-pulse");
    expect(a!.getAttribute("data-x")).toBe("1");
    expect(a!.dataset.size).toBe("sm");
    expect(a!.hasAttribute("data-full-width")).toBe(true);
    expect(b!.dataset.size).toBe("lg");
  });
});

describe("StatusPill", () => {
  it("shows text with a decorative dot and resolves tone from a status code", () => {
    const registry = createRegistry().use({ name: "clinic.status", statusTones: { CONFIRMED: "success" } });
    render(<KiorlyUIProvider registry={registry}><StatusPill status="confirmed">Confirmed</StatusPill></KiorlyUIProvider>);
    const pill = screen.getByText("Confirmed").parentElement!;
    expect(pill.dataset.tone).toBe("success");
    expect(pill.dataset.status).toBe("CONFIRMED");
    expect(pill.querySelector(".kui-pill__dot")?.getAttribute("aria-hidden")).toBe("true");
  });
  it("explicit tone beats status, live adds role=status", () => {
    render(<StatusPill tone="danger" status="X" live>Late</StatusPill>);
    const pill = screen.getByRole("status");
    expect(pill.dataset.tone).toBe("danger");
  });
});

describe("states", () => {
  it("EmptyState has a heading at the requested level and slots", () => {
    render(<EmptyState title="Nothing here" description="Add one" icon={<svg />} action={<Button>Add</Button>} headingLevel={3} />);
    expect(screen.getByRole("heading", { level: 3, name: "Nothing here" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
  });
  it("ErrorState is an alert with the detail shown", () => {
    render(<ErrorState title="Failed" detail="req-123" />);
    expect(screen.getByRole("alert").textContent).toContain("req-123");
  });
  it("LoadingState announces politely with visible text; Skeleton is hidden from assistive tech", () => {
    render(<><LoadingState label="Loading visits" /><Skeleton data-testid="sk" /></>);
    const s = screen.getByRole("status");
    expect(s.getAttribute("aria-live")).toBe("polite");
    expect(s.textContent).toBe("Loading visits");
    expect(screen.getByTestId("sk").getAttribute("aria-hidden")).toBe("true");
  });
});

describe("TextField", () => {
  it("wires label, description and error", () => {
    render(<TextField label="Email" description="Work email" error="Invalid" required requiredMark="*" type="email" />);
    const input = screen.getByLabelText(/Email/);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")!.split(" ");
    expect(describedBy).toHaveLength(2);
    expect(document.getElementById(describedBy[1]!)?.getAttribute("role")).toBe("alert");
    expect(input.getAttribute("dir")).toBe("ltr");
  });
  it("no error means no aria-invalid and no describedby", () => {
    render(<TextField label="Name" />);
    const input = screen.getByLabelText("Name");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
    expect(input.hasAttribute("dir")).toBe(false);
  });
  it("useField ids are stable and unique per field", () => {
    function Probe() { const a = useField(); const b = useField(); return <i data-a={a.ids.controlId} data-b={b.ids.controlId} />; }
    const { container } = render(<Probe />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.dataset.a).not.toBe(el.dataset.b);
  });
});

describe("PhoneField", () => {
  it("is ltr tel with phone keypad and converts Arabic-Indic digits as the user types", () => {
    const onValueChange = vi.fn();
    render(<PhoneField label="Phone" onValueChange={onValueChange} />);
    const input = screen.getByLabelText("Phone") as HTMLInputElement;
    expect(input.type).toBe("tel");
    expect(input.inputMode).toBe("tel");
    expect(input.getAttribute("dir")).toBe("ltr");
    fireEvent.change(input, { target: { value: "٠١٠٠١٢٣" } });
    expect(onValueChange).toHaveBeenLastCalledWith("0100123");
    expect(input.value).toBe("0100123");
  });
  it("controlled value is respected", () => {
    const { rerender } = render(<PhoneField label="Phone" value="+20" />);
    expect((screen.getByLabelText("Phone") as HTMLInputElement).value).toBe("+20");
    rerender(<PhoneField label="Phone" value="+201" />);
    expect((screen.getByLabelText("Phone") as HTMLInputElement).value).toBe("+201");
  });
});
