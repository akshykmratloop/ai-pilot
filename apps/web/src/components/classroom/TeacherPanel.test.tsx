import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TeacherPanel } from "./TeacherPanel";
import type { TeacherMood } from "./types";

afterEach(cleanup);

describe("TeacherPanel", () => {
  it("renders Aria as the title", () => {
    render(<TeacherPanel mood="idle" speech={null} stepTitle={null} isPlanning={false} />);
    expect(screen.getByText("Aria")).toBeInTheDocument();
  });

  it("displays step title when provided", () => {
    render(<TeacherPanel mood="idle" speech={null} stepTitle="Gravity 101" isPlanning={false} />);
    expect(screen.getByText("Gravity 101")).toBeInTheDocument();
  });

  it("sets avatar aria-label for each mood", () => {
    const moods: TeacherMood[] = ["idle", "speaking", "listening", "thinking"];
    moods.forEach((mood) => {
      const { unmount } = render(
        <TeacherPanel mood={mood} speech={null} stepTitle={null} isPlanning={false} />,
      );
      const avatar = screen.getByRole("img", { name: `Aria, ${mood}` });
      expect(avatar).toBeInTheDocument();
      unmount();
    });
  });

  it("shows speech text in aria-live region", () => {
    render(
      <TeacherPanel
        mood="speaking"
        speech="Let me explain this..."
        stepTitle={null}
        isPlanning={false}
      />,
    );
    const liveRegion = screen.getByRole("status");
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Let me explain this...")).toBeInTheDocument();
  });

  it("shows planning message when isPlanning is true", () => {
    render(<TeacherPanel mood="thinking" speech={null} stepTitle={null} isPlanning={true} />);
    expect(screen.getByText(/aria is planning your lesson/i)).toBeInTheDocument();
  });

  it("shows ready message when idle with no speech", () => {
    render(<TeacherPanel mood="idle" speech={null} stepTitle={null} isPlanning={false} />);
    expect(screen.getByText("Aria is ready")).toBeInTheDocument();
  });

  it("prioritizes planning message over speech", () => {
    render(
      <TeacherPanel mood="thinking" speech="Some speech" stepTitle={null} isPlanning={true} />,
    );
    expect(screen.getByText(/aria is planning your lesson/i)).toBeInTheDocument();
    expect(screen.queryByText("Some speech")).not.toBeInTheDocument();
  });

  it("displays speech when not planning", () => {
    render(
      <TeacherPanel
        mood="speaking"
        speech="Water boils at 100°C"
        stepTitle={null}
        isPlanning={false}
      />,
    );
    expect(screen.getByText("Water boils at 100°C")).toBeInTheDocument();
    expect(screen.queryByText(/aria is planning/i)).not.toBeInTheDocument();
  });

  it("caption region has overflow scrolling", () => {
    render(<TeacherPanel mood="idle" speech={null} stepTitle={null} isPlanning={false} />);
    const captionRegion = screen.getByRole("status");
    expect(captionRegion).toHaveClass("overflow-y-auto", "overscroll-contain");
    expect(captionRegion).toHaveClass("max-h-24", "min-h-0");
  });

  it("renders with custom className", () => {
    render(
      <TeacherPanel
        mood="idle"
        speech={null}
        stepTitle={null}
        isPlanning={false}
        className="custom-class"
      />,
    );
    expect(screen.getByText("Aria").closest(".custom-class")).toBeInTheDocument();
  });
});
