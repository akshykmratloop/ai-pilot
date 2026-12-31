import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VisualSlot } from "@/lib/classroom/types";
import { StepRail } from "./StepRail";

afterEach(cleanup);

describe("StepRail", () => {
  const steps = [
    { index: 0, title: "Introduction" },
    { index: 1, title: "Main Concept" },
    { index: 2, title: "Example" },
  ];

  const visuals: Record<number, VisualSlot> = {
    0: { state: "ready", visual: { html: "", kind: "canvas", stepIndex: 0 } },
    1: { state: "pending" },
    2: { state: "failed" },
  };

  it("renders all steps in an ordered list with proper nav", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    expect(screen.getByRole("navigation", { name: "Lesson steps" })).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();

    steps.forEach((step) => {
      expect(screen.getByRole("button", { name: step.title })).toBeInTheDocument();
    });
  });

  it("marks current step with aria-current='step'", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={1} onSelect={onSelect} />);

    expect(screen.getByRole("button", { name: "Main Concept" })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("button", { name: "Introduction" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("calls onSelect with index when step is clicked", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("button", { name: "Example" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("shows ready indicator for ready visuals", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    const introButton = screen.getByRole("button", { name: "Introduction" });
    expect(introButton.querySelector('[class*="bg-brand"]')).toBeInTheDocument();
  });

  it("shows pending spinner for pending visuals", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    const conceptButton = screen.getByRole("button", { name: "Main Concept" });
    expect(conceptButton.querySelector('[class*="animate-spin"]')).toBeInTheDocument();
  });

  it("shows failed indicator for failed visuals", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    const exampleButton = screen.getByRole("button", { name: /Example/ });
    expect(exampleButton.querySelector('[class*="bg-text-dim"]')).toBeInTheDocument();
  });

  it("supports keyboard navigation with focus ring", () => {
    const onSelect = vi.fn();
    render(<StepRail steps={steps} visuals={visuals} currentStep={0} onSelect={onSelect} />);

    const button = screen.getByRole("button", { name: "Main Concept" });
    expect(button).toHaveClass("focus:ring-2", "focus:ring-ring");
  });
});
