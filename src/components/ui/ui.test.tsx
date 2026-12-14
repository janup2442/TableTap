import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Badge, Button, Card, Input, Sheet, Stepper, Toast, VegMark, buttonClasses } from ".";

afterEach(cleanup);

describe("Button", () => {
  it("defaults to type=button so it never submits forms by accident", () => {
    render(<Button>Pay</Button>);
    expect(screen.getByRole("button", { name: "Pay" }).getAttribute("type")).toBe("button");
  });

  it("uses theme tokens for variants and a 44 px minimum height", () => {
    expect(buttonClasses("primary")).toContain("bg-primary");
    expect(buttonClasses("soft")).toContain("bg-primary-soft");
    expect(buttonClasses()).toContain("min-h-11");
  });
});

describe("Input", () => {
  it("links the label, hint and error to the input", () => {
    render(<Input label="Phone" hint="10 digits" error="Enter a valid number" />);
    const input = screen.getByLabelText("Phone");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby") ?? "";
    expect(describedBy.split(" ")).toHaveLength(2);
    expect(screen.getByText("Enter a valid number")).toBeDefined();
  });
});

describe("VegMark", () => {
  it("has an accessible label for veg and non-veg", () => {
    render(
      <>
        <VegMark veg />
        <VegMark veg={false} />
      </>,
    );
    expect(screen.getByRole("img", { name: "Vegetarian" })).toBeDefined();
    expect(screen.getByRole("img", { name: "Non-vegetarian" })).toBeDefined();
  });
});

describe("Stepper", () => {
  it("shows Add at zero and calls onChange(1)", () => {
    const onChange = vi.fn();
    render(<Stepper itemName="Masala Chai" quantity={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Add Masala Chai" }));
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("steps up and down and stops at max", () => {
    const onChange = vi.fn();
    const { rerender } = render(<Stepper itemName="Chai" quantity={2} onChange={onChange} max={3} />);
    fireEvent.click(screen.getByRole("button", { name: "Add one Chai" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove one Chai" }));
    expect(onChange.mock.calls).toEqual([[3], [1]]);

    rerender(<Stepper itemName="Chai" quantity={3} onChange={onChange} max={3} />);
    expect(screen.getByRole("button", { name: "Add one Chai" }).hasAttribute("disabled")).toBe(true);
  });

  it("removes the item when stepping below one", () => {
    const onChange = vi.fn();
    render(<Stepper itemName="Chai" quantity={1} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Chai" }));
    expect(onChange).toHaveBeenCalledWith(0);
  });
});

describe("Card and Badge", () => {
  it("render children", () => {
    render(
      <Card accent>
        <Badge tone="success">Paid</Badge>
      </Card>,
    );
    expect(screen.getByText("Paid").className).toContain("bg-success-soft");
  });
});

describe("Sheet and Toast", () => {
  it("renders Sheet title and closes on button click", () => {
    const onClose = vi.fn();
    render(
      <Sheet open onClose={onClose} title="Edit item">
        <p>Form body</p>
      </Sheet>,
    );
    expect(screen.getByText("Edit item")).toBeDefined();
    expect(screen.getByText("Form body")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders Toast message and dismisses", () => {
    const onDismiss = vi.fn();
    render(<Toast message="Saved" tone="success" onDismiss={onDismiss} />);
    expect(screen.getByRole("status").textContent).toContain("Saved");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
