import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlackboardStage } from "./BlackboardStage";
import type { VisualSlot } from "@/lib/classroom/types";

afterEach(cleanup);

vi.mock("boneyard-js/react", () => ({
  Skeleton: ({
    loading,
    children,
    fixture,
  }: {
    loading: boolean;
    children: React.ReactNode;
    fixture: React.ReactNode;
  }) => (loading ? fixture : children),
}));

describe("BlackboardStage", () => {
  it("shows loading state when slot is null", () => {
    render(<BlackboardStage slot={null} caption={null} paused={false} />);
    expect(screen.getByText("Aria is drawing the board")).toBeInTheDocument();
  });

  it("shows loading state when slot.state is pending", () => {
    const slot: VisualSlot = { state: "pending" };
    render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    expect(screen.getByText("Aria is drawing the board")).toBeInTheDocument();
  });

  // The point of the card: the board carries readable content from the first frame,
  // instead of shimmering for as long as the picture takes to generate.
  it("writes the opening card instead of a skeleton while there is no picture", () => {
    render(
      <BlackboardStage
        slot={null}
        opening={{ title: "How Plants Make Food", note: "Aria is getting the class ready." }}
        caption={null}
        paused={false}
      />,
    );
    expect(screen.getByRole("heading", { name: "How Plants Make Food" })).toBeInTheDocument();
    expect(screen.getByText("Aria is getting the class ready.")).toBeInTheDocument();
    expect(screen.getByText("Aria is drawing the board")).toBeInTheDocument();
  });

  it("drops the card the moment a real picture is ready", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: { stepIndex: 0, kind: "svg", html: "<p>Test</p>" },
    };
    render(
      <BlackboardStage
        slot={slot}
        opening={{ title: "Sunlight", note: "Aria is drawing this one." }}
        caption={null}
        paused={false}
      />,
    );
    expect(screen.queryByRole("heading", { name: "Sunlight" })).not.toBeInTheDocument();
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("shows failed message when slot.state is failed", () => {
    const slot: VisualSlot = { state: "failed" };
    render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    expect(screen.getByText(/aria couldn't draw this one/i)).toBeInTheDocument();
  });

  it("renders Blackboard component when slot.state is ready", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("renders iframe with correct sandbox attribute", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    const iframe = screen.getByTitle("Blackboard") as HTMLIFrameElement;
    expect(iframe).toHaveAttribute("sandbox", "allow-scripts");
  });

  it("shows caption when provided", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    render(<BlackboardStage slot={slot} caption="Learn this!" paused={false} />);
    expect(screen.getByText("Learn this!")).toBeInTheDocument();
  });

  it("hides caption when not provided", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    const { container } = render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    const captionDiv = container.querySelector(".pointer-events-none");
    expect(captionDiv).not.toBeInTheDocument();
  });

  it("forwards onRuntimeError to Blackboard", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    const onError = vi.fn();
    render(<BlackboardStage slot={slot} caption={null} paused={false} onRuntimeError={onError} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("forwards paused state to Blackboard", () => {
    const slot: VisualSlot = {
      state: "ready",
      visual: {
        stepIndex: 0,
        kind: "svg",
        html: "<p>Test</p>",
      },
    };
    const { rerender } = render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
    rerender(<BlackboardStage slot={slot} caption={null} paused={true} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });
});
