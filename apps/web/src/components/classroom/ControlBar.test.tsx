import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ControlBar } from "./ControlBar";

afterEach(cleanup);

describe("ControlBar", () => {
  const defaultProps = {
    phase: "teaching" as const,
    isPlaying: false,
    canPrevious: true,
    canNext: true,
    isMuted: false,
    isListening: false,
    canListen: true,
    canSpeak: true,
    disabled: false,
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onTogglePlay: vi.fn(),
    onToggleMute: vi.fn(),
    onRaiseHand: vi.fn(),
    onExplainDeeper: vi.fn(),
  };

  it("renders all control buttons", () => {
    render(<ControlBar {...defaultProps} />);

    expect(screen.getByLabelText("Previous step")).toBeInTheDocument();
    expect(screen.getByText("Play")).toBeInTheDocument();
    expect(screen.getByLabelText("Next step")).toBeInTheDocument();
    expect(screen.getByLabelText("Raise hand")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Explain deeper" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Mute|Unmute/)).toBeInTheDocument();
  });

  it("fires onPrevious when Previous is clicked", () => {
    const onPrevious = vi.fn();
    render(<ControlBar {...defaultProps} onPrevious={onPrevious} />);

    fireEvent.click(screen.getByLabelText("Previous step"));
    expect(onPrevious).toHaveBeenCalled();
  });

  it("fires onNext when Next is clicked", () => {
    const onNext = vi.fn();
    render(<ControlBar {...defaultProps} onNext={onNext} />);

    fireEvent.click(screen.getByLabelText("Next step"));
    expect(onNext).toHaveBeenCalled();
  });

  it("fires onTogglePlay when Play/Pause is clicked", () => {
    const onTogglePlay = vi.fn();
    render(<ControlBar {...defaultProps} onTogglePlay={onTogglePlay} />);

    fireEvent.click(screen.getByText("Play"));
    expect(onTogglePlay).toHaveBeenCalled();
  });

  it("swaps Play/Pause label based on isPlaying", () => {
    const { rerender } = render(<ControlBar {...defaultProps} isPlaying={false} />);
    expect(screen.getByRole("button", { name: /Play/ })).toBeInTheDocument();

    rerender(<ControlBar {...defaultProps} isPlaying={true} />);
    expect(screen.getByRole("button", { name: /Pause/ })).toBeInTheDocument();
  });

  it("disables Previous when canPrevious is false", () => {
    render(<ControlBar {...defaultProps} canPrevious={false} />);

    expect(screen.getByLabelText("Previous step")).toBeDisabled();
  });

  it("disables Next when canNext is false", () => {
    render(<ControlBar {...defaultProps} canNext={false} />);

    expect(screen.getByLabelText("Next step")).toBeDisabled();
  });

  it("fires onRaiseHand when Raise hand is clicked", () => {
    const onRaiseHand = vi.fn();
    render(<ControlBar {...defaultProps} onRaiseHand={onRaiseHand} />);

    fireEvent.click(screen.getByLabelText("Raise hand"));
    expect(onRaiseHand).toHaveBeenCalled();
  });

  it("sets aria-pressed when listening/muted", () => {
    render(<ControlBar {...defaultProps} isListening={true} isMuted={true} />);

    expect(screen.getByLabelText("Stop listening")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Unmute")).toHaveAttribute("aria-pressed", "true");
  });

  it("disables Raise hand when canListen is false", () => {
    render(<ControlBar {...defaultProps} canListen={false} />);

    expect(screen.getByLabelText("Raise hand")).toBeDisabled();
    expect(screen.getByLabelText("Raise hand")).toHaveAttribute(
      "title",
      expect.stringContaining("Voice input isn't supported"),
    );
  });

  it("disables Mute when canSpeak is false", () => {
    render(<ControlBar {...defaultProps} canSpeak={false} />);

    expect(screen.getByLabelText(/Mute|Unmute/)).toBeDisabled();
  });

  it("disables all controls when disabled prop is true", () => {
    render(
      <ControlBar
        {...defaultProps}
        disabled={true}
        canPrevious={true}
        canNext={true}
        canListen={true}
        canSpeak={true}
      />,
    );

    expect(screen.getByLabelText("Previous step")).toBeDisabled();
    expect(screen.getByText("Play").closest("button")).toBeDisabled();
    expect(screen.getByLabelText("Next step")).toBeDisabled();
    expect(screen.getByLabelText("Raise hand")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Explain deeper" })).toBeDisabled();
    expect(screen.getByLabelText(/Mute|Unmute/)).toBeDisabled();
  });

  it("fires onExplainDeeper when clicked", () => {
    const onExplainDeeper = vi.fn();
    render(<ControlBar {...defaultProps} onExplainDeeper={onExplainDeeper} />);

    fireEvent.click(screen.getByRole("button", { name: "Explain deeper" }));
    expect(onExplainDeeper).toHaveBeenCalled();
  });

  it("fires onToggleMute when mute is clicked", () => {
    const onToggleMute = vi.fn();
    render(<ControlBar {...defaultProps} onToggleMute={onToggleMute} />);

    fireEvent.click(screen.getByLabelText("Mute"));
    expect(onToggleMute).toHaveBeenCalled();
  });

  it("displays current phase as a chip", () => {
    render(<ControlBar {...defaultProps} phase="planning" />);

    expect(screen.getByText("Planning")).toBeInTheDocument();
  });

  it("renders toolbar with proper role and aria-label", () => {
    render(<ControlBar {...defaultProps} />);

    const toolbar = screen.getByRole("toolbar");
    expect(toolbar).toHaveAttribute("aria-label", "Lesson controls");
  });

  it("supports all phase values", () => {
    const phases = [
      "idle",
      "planning",
      "teaching",
      "paused",
      "answering",
      "finished",
      "error",
    ] as const;

    phases.forEach((phase) => {
      const { unmount } = render(<ControlBar {...defaultProps} phase={phase} />);
      expect(screen.getByText(phase.charAt(0).toUpperCase() + phase.slice(1))).toBeInTheDocument();
      unmount();
    });
  });
});
