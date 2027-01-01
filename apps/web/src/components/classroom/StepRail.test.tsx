import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VisualSlot } from "@/lib/classroom/types";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import { StepRail } from "./StepRail";

/** Same approach as `BlackboardStage.test.tsx`: the real Skeleton needs a registered bone. */
vi.mock("boneyard-js/react", () => ({
  Skeleton: ({ name, fixture }: { name: string; fixture: React.ReactNode }) => (
    <div data-bone={name}>{fixture}</div>
  ),
  // The @/components/ui barrel reaches BoneyardRegistry -> src/bones/registry.ts, which calls this.
  configureBoneyard: () => undefined,
}));

afterEach(cleanup);

describe("StepRail", () => {
  const steps = [
    { index: 0, title: "Introduction" },
    { index: 1, title: "Main Concept" },
    { index: 2, title: "Example" },
  ];

  /**
   * Keyed by step index, and the items agree with the key. The rail joins `steps[].index`
   * against this record, so a picture filed under the wrong index shows its dot on the wrong row.
   */
  const visuals: Record<number, VisualSlot> = {
    0: { state: "ready", item: boardItem({ stepIndex: 0, kind: "canvas" }) },
    1: { state: "pending", visualId: VISUAL_IDS[1] },
    2: { state: "failed", visualId: VISUAL_IDS[2] },
  };

  /**
   * The window between `plan_started` and the first `plan_step`. `ClassroomScreen` renders the rail
   * unconditionally so this state is actually reached in a live lesson, not only on the capture page.
   */
  it("shows the step-rail skeleton while no steps have arrived", () => {
    render(<StepRail steps={[]} visuals={{}} currentStep={0} langChip={null} onSelect={vi.fn()} />);

    expect(screen.getByRole("navigation", { name: "Lesson steps" })).toBeInTheDocument();
    expect(document.querySelector('[data-bone="step-rail"]')).not.toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Aria is planning the lesson");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("renders all steps in an ordered list with proper nav", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Lesson steps" })).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();

    steps.forEach((step) => {
      expect(screen.getByRole("button", { name: step.title })).toBeInTheDocument();
    });
  });

  it("marks current step with aria-current='step'", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={1}
        langChip={null}
        onSelect={onSelect}
      />,
    );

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
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Example" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("shows ready indicator for ready visuals", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    const introButton = screen.getByRole("button", { name: "Introduction" });
    expect(introButton.querySelector('[class*="bg-brand"]')).toBeInTheDocument();
  });

  it("shows pending spinner for pending visuals", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    const conceptButton = screen.getByRole("button", { name: "Main Concept" });
    expect(conceptButton.querySelector('[class*="animate-spin"]')).toBeInTheDocument();
  });

  it("shows failed indicator for failed visuals", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    const exampleButton = screen.getByRole("button", { name: /Example/ });
    expect(exampleButton.querySelector('[class*="bg-text-dim"]')).toBeInTheDocument();
  });

  it("supports keyboard navigation with focus ring", () => {
    const onSelect = vi.fn();
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={onSelect}
      />,
    );

    const button = screen.getByRole("button", { name: "Main Concept" });
    expect(button).toHaveClass("focus:ring-2", "focus:ring-ring");
  });

  /**
   * The chip after a mid-class language switch. Without it the student sees the steps they were
   * taught in English sitting in a class the header now calls Hindi, with nothing to explain why
   * those titles did not change.
   */
  it("marks only the steps taught before a language switch", () => {
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={1}
        langChip={{ fromStepIndex: 1, previousLang: "en" }}
        onSelect={vi.fn()}
      />,
    );
    const chips = screen.getAllByText("English");
    expect(chips).toHaveLength(1);
    expect(chips[0]?.closest("li")).toHaveTextContent(steps[0]!.title);
  });

  it("marks nothing when the class never switched", () => {
    render(
      <StepRail
        steps={steps}
        visuals={visuals}
        currentStep={0}
        langChip={null}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.queryByText("English")).toBeNull();
  });
});
