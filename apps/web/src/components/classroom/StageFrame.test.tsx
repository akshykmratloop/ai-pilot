import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "@aipilot/protocol";
import { initialClassroomState } from "@/lib/classroom/reducer";
import type { ClassroomPhase } from "@/lib/classroom/types";
import { boardItem } from "@/test/board.testkit";
import { StageFrame, type StageFrameProps } from "./StageFrame";
import { deriveLessonControls } from "./useLessonControls";
import { makePlayer } from "./usePlayer.testkit";

/** The real board mounts an iframe; this file is about the frame around it. */
vi.mock("./BlackboardStage", () => ({
  BlackboardStage: ({ onRuntimeError }: { onRuntimeError?: (message: string) => void }) => (
    <button type="button" onClick={() => onRuntimeError?.("boom")}>
      Board
    </button>
  ),
}));

afterEach(cleanup);

const COPY = strings("en").classroom;
const CONTROLS = deriveLessonControls(initialClassroomState(), "Photosynthesis", COPY);

function renderFrame(props: Partial<StageFrameProps> = {}) {
  return render(
    <StageFrame
      phase={"teaching" satisfies ClassroomPhase}
      level="primary"
      lang="en"
      lessonId="lesson-a"
      controls={CONTROLS}
      player={makePlayer()}
      cueSentence={-1}
      onPrevious={vi.fn()}
      onNext={vi.fn()}
      onReplay={vi.fn()}
      onRepair={vi.fn(async () => undefined)}
      {...props}
    />,
  );
}

describe("StageFrame", () => {
  it("shows the replay banner only once the lesson has finished", () => {
    const onReplay = vi.fn();
    const { rerender, container } = renderFrame();
    expect(screen.queryByRole("button", { name: "Replay" })).not.toBeInTheDocument();

    rerender(
      <StageFrame
        phase="finished"
        level="primary"
        lang="en"
        lessonId="lesson-a"
        controls={CONTROLS}
        player={makePlayer()}
        cueSentence={-1}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
        onReplay={onReplay}
        onRepair={vi.fn(async () => undefined)}
      />,
    );
    expect(screen.getByText("Lesson complete!")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(onReplay).toHaveBeenCalledTimes(1);
    // The banner is a sibling inside the same section, not a replacement for the board.
    expect(container.querySelector("section")?.children).toHaveLength(3);
  });

  it("repairs the picture the stage is actually showing", () => {
    const onRepair = vi.fn(async () => undefined);
    const item = boardItem({ stepIndex: 0 });
    const controls = { ...CONTROLS, stageItem: item };
    renderFrame({ controls, onRepair });

    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    expect(onRepair).toHaveBeenCalledWith(item.visualId, "boom");
  });

  it("reports a crash with no named picture rather than staying silent", () => {
    const onRepair = vi.fn(async () => undefined);
    renderFrame({ onRepair });

    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    expect(onRepair).toHaveBeenCalledWith(null, "boom");
  });

  /**
   * The fixed-shell chain, asserted as CLASSES. jsdom performs no layout, so this proves the
   * element kept the classes that make the shell work, not that the shell works — task 4.7's
   * Playwright `scrollHeight === innerHeight` check is the real gate.
   */
  it("keeps the shell's shrink chain on the grid cell and the board box", () => {
    const { container } = renderFrame();
    const section = container.querySelector("section");
    expect(section).toHaveClass("flex", "flex-col", "lg:min-h-0");

    const board = section?.firstElementChild;
    expect(board).toHaveClass("lg:min-h-0", "lg:flex-1");
  });
});
