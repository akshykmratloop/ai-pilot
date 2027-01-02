import { MAX_VISUAL_HTML_CHARS } from "@aipilot/protocol";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlackboardStage } from "./BlackboardStage";
import type { VisualSlot } from "@/lib/classroom/types";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";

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

const READY: VisualSlot = { state: "ready", item: boardItem({ html: "<p>Test</p>" }) };

describe("BlackboardStage", () => {
  it("shows loading state when slot is null", () => {
    render(<BlackboardStage slot={null} caption={null} paused={false} />);
    expect(screen.getByText("Aria is drawing the board")).toBeInTheDocument();
  });

  it("shows loading state when slot.state is pending", () => {
    const slot: VisualSlot = { state: "pending", visualId: null };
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
    render(
      <BlackboardStage
        slot={READY}
        opening={{ title: "Sunlight", note: "Aria is drawing this one." }}
        caption={null}
        paused={false}
      />,
    );
    expect(screen.queryByRole("heading", { name: "Sunlight" })).not.toBeInTheDocument();
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("shows failed message when slot.state is failed", () => {
    const slot: VisualSlot = { state: "failed", visualId: VISUAL_IDS[0] };
    render(<BlackboardStage slot={slot} caption={null} paused={false} />);
    expect(screen.getByText(/aria couldn't draw this one/i)).toBeInTheDocument();
  });

  /**
   * An ABANDONED picture: its stream died before the server minted an id, so `visualId` is null,
   * and the step still has an opening because `useLessonControls` always supplies one. This is the
   * case that used to hang — the opening won and the student watched "Aria is drawing this one"
   * for the rest of the class. The failed card must win over the opening, not sit behind it.
   */
  it("shows the failed card, not the opening card, for an abandoned picture", () => {
    const slot: VisualSlot = { state: "failed", visualId: null };
    render(
      <BlackboardStage
        slot={slot}
        opening={{ title: "Sunlight", note: "Aria is drawing this one." }}
        caption={null}
        paused={false}
      />,
    );
    expect(screen.getByText(/aria couldn't draw this one/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sunlight" })).not.toBeInTheDocument();
    expect(screen.queryByText("Aria is drawing the board")).not.toBeInTheDocument();
  });

  it("renders Blackboard component when slot.state is ready", () => {
    render(<BlackboardStage slot={READY} caption={null} paused={false} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("renders iframe with correct sandbox attribute", () => {
    render(<BlackboardStage slot={READY} caption={null} paused={false} />);
    const iframe = screen.getByTitle("Blackboard") as HTMLIFrameElement;
    expect(iframe).toHaveAttribute("sandbox", "allow-scripts");
  });

  it("shows caption when provided", () => {
    render(<BlackboardStage slot={READY} caption="Learn this!" paused={false} />);
    expect(screen.getByText("Learn this!")).toBeInTheDocument();
  });

  it("hides caption when not provided", () => {
    const { container } = render(<BlackboardStage slot={READY} caption={null} paused={false} />);
    const captionDiv = container.querySelector(".pointer-events-none");
    expect(captionDiv).not.toBeInTheDocument();
  });

  it("forwards onRuntimeError to Blackboard", () => {
    const onError = vi.fn();
    render(<BlackboardStage slot={READY} caption={null} paused={false} onRuntimeError={onError} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  it("forwards paused state to Blackboard", () => {
    const { rerender } = render(<BlackboardStage slot={READY} caption={null} paused={false} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
    rerender(<BlackboardStage slot={READY} caption={null} paused={true} />);
    expect(screen.getByTestId("blackboard")).toBeInTheDocument();
  });

  /**
   * The stage decides a too-big picture is a failed picture, before the board mounts.
   *
   * It used to learn this from the board, through an effect that fired after the empty frame had
   * already rendered — so the student saw a blank board for a frame and a repair was requested for
   * a document no repair could shrink. Deciding here means the card below is what they see, and it
   * is the state the stage already had for a picture that failed.
   */
  it("shows the failed card for a picture too big to draw, and never mounts the board", () => {
    const onError = vi.fn();
    const huge: VisualSlot = {
      state: "ready",
      item: boardItem({ html: "x".repeat(MAX_VISUAL_HTML_CHARS + 1) }),
    };
    render(<BlackboardStage slot={huge} caption={null} paused={false} onRuntimeError={onError} />);

    expect(screen.getByText(/couldn't draw this one/i)).toBeInTheDocument();
    expect(screen.queryByTestId("blackboard")).not.toBeInTheDocument();
    // No repair is asked for: the model cannot make the same answer smaller on request, and
    // `repairPrompt` quotes the previous HTML, so an over-long document would overflow that too.
    expect(onError).not.toHaveBeenCalled();
  });
});
