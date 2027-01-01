import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initialClassroomState } from "@/lib/classroom/reducer";
import type { ClassroomState } from "@/lib/classroom/types";
import { ClassroomAside, type ClassroomAsideProps } from "./ClassroomAside";
import { TAUGHT } from "./usePlayer.testkit";

/** `StepRail` renders a boneyard `Skeleton`, whose real one needs a `ResizeObserver`. */
vi.mock("boneyard-js/react", () => ({
  Skeleton: ({ name, fixture }: { name: string; fixture: React.ReactNode }) => (
    <div data-bone={name}>{fixture}</div>
  ),
  // The @/components/ui barrel reaches BoneyardRegistry -> src/bones/registry.ts, which calls this.
  configureBoneyard: () => undefined,
}));

afterEach(cleanup);

function renderAside(
  state: Partial<ClassroomState> = {},
  props: Partial<ClassroomAsideProps> = {},
) {
  return render(
    <ClassroomAside
      state={{ ...initialClassroomState(), ...state }}
      stepTitle={null}
      disabled={false}
      mood="idle"
      caption={null}
      interim=""
      micError={null}
      voiceMissing={false}
      onSelectStep={vi.fn()}
      onSend={vi.fn()}
      {...props}
    />,
  );
}

const MIC_MESSAGE = "I couldn't hear you — check the microphone.";

/**
 * By role AND content, because the notebook's composer is a `TextField` whose error slot renders
 * an empty `role="alert"` at all times (`TextField.tsx:79`). Matching on the role alone would
 * find that one and pass whether or not the microphone ever said anything.
 */
function micAlert() {
  return screen.queryAllByRole("alert").find((el) => el.textContent === MIC_MESSAGE) ?? null;
}

describe("ClassroomAside", () => {
  /**
   * `micError` arrives as a prop. The microphone lives in `usePlayer`, which owns the recogniser
   * and turns its error code into a readable sentence; this component only shows the sentence,
   * so the test hands it one rather than mocking `useStt`.
   */
  it("announces a microphone problem, and says nothing when there is none", () => {
    const { rerender } = renderAside();
    expect(micAlert()).toBeNull();

    rerender(
      <ClassroomAside
        state={initialClassroomState()}
        stepTitle={null}
        disabled={false}
        mood="idle"
        caption={null}
        interim=""
        micError={MIC_MESSAGE}
        voiceMissing={false}
        onSelectStep={vi.fn()}
        onSend={vi.fn()}
      />,
    );
    expect(micAlert()).toBeVisible();
  });

  it("shows the rail while the plan is still arriving, instead of hiding it", () => {
    renderAside({ phase: "planning" });
    expect(screen.getByRole("navigation", { name: "Lesson steps" })).toBeInTheDocument();
  });

  // A title the rail does not also carry, so the assertion names Aria's line and not a step button.
  it("names the step Aria is on", () => {
    renderAside({ phase: "teaching", lesson: TAUGHT }, { stepTitle: "How light becomes food" });
    expect(screen.getByText("How light becomes food")).toBeVisible();
  });

  it("locks the notebook until a lesson exists", () => {
    renderAside({}, { disabled: true });
    expect(screen.getByPlaceholderText("Ask Aria a question...")).toBeDisabled();
  });

  it("sends a typed question to the player", () => {
    const onSend = vi.fn();
    renderAside({ phase: "teaching", lesson: TAUGHT }, { onSend });

    const input = screen.getByPlaceholderText("Ask Aria a question...");
    fireEvent.change(input, { target: { value: "Why is it green?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).toHaveBeenCalledWith("Why is it green?");
  });

  /**
   * The other half of the fixed-shell chain (see `StageFrame.test.tsx`). Classes, not behaviour:
   * jsdom runs no layout, so task 4.7's Playwright `scrollHeight === innerHeight` check is the
   * real gate.
   */
  it("keeps the shell's shrink chain on the grid cell and the chat box", () => {
    renderAside();
    const aside = screen.getByRole("complementary");
    expect(aside).toHaveClass("flex", "flex-col", "lg:min-h-0");

    // Third child: Aria, the rail, then the notebook. Asserted by what it holds rather than
    // trusted, so a reordering fails here loudly instead of silently checking the wrong box.
    const chat = aside.children[2];
    expect(chat).toContainElement(screen.getByRole("log", { name: "Chat messages" }));
    expect(chat).toHaveClass("lg:min-h-0", "lg:flex-1");
  });
});
