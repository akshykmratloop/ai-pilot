import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkError } from "@/lib/api/errors";
import { streamLessonEvents, type LessonEvent } from "@/lib/sse/stream";
import { useStt, useTts } from "@/lib/voice";
import { VISUAL_IDS, boardItem } from "@/test/board.testkit";
import { ClassroomScreen } from "./ClassroomScreen";
import { LESSON, makeStt, makeTts } from "./usePlayer.testkit";

vi.mock("@/lib/sse/stream", () => ({ streamLessonEvents: vi.fn() }));
vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));
/**
 * `StepRail` renders a boneyard `Skeleton` while the plan is still arriving, and the real one needs
 * a `ResizeObserver` that jsdom does not provide. `BlackboardStage` is mocked below, so boneyard
 * never reached this file before the rail started using it.
 */
vi.mock("boneyard-js/react", () => ({
  Skeleton: ({ name, fixture }: { name: string; fixture: React.ReactNode }) => (
    <div data-bone={name}>{fixture}</div>
  ),
  // The @/components/ui barrel reaches BoneyardRegistry -> src/bones/registry.ts, which calls this.
  configureBoneyard: () => undefined,
}));
vi.mock("./BlackboardStage", () => ({
  BlackboardStage: ({
    slot,
    opening,
    caption,
    onRuntimeError,
  }: {
    slot: { state: string } | null;
    opening?: { title: string; note: string } | null;
    caption: string | null;
    onRuntimeError?: (message: string) => void;
  }) => (
    <div>
      Board: {caption}
      {opening && <span>Writing: {opening.title}</span>}
      {slot?.state === "ready" && (
        <button onClick={() => onRuntimeError?.("ReferenceError: boom")}>Crash picture</button>
      )}
    </div>
  ),
}));

function streamOf(...events: LessonEvent[]) {
  vi.mocked(streamLessonEvents).mockImplementation(async function* () {
    yield* events;
  });
}

function failingStream(error: Error): AsyncGenerator<LessonEvent> {
  const stream: AsyncGenerator<LessonEvent> = {
    next: () => Promise.reject(error),
    return: () => Promise.resolve({ done: true, value: undefined }),
    throw: (reason: unknown) => Promise.reject(reason),
    [Symbol.asyncIterator]: () => stream,
    [Symbol.asyncDispose]: () => Promise.resolve(),
  };
  return stream;
}

beforeEach(() => {
  vi.mocked(useTts).mockReturnValue(makeTts({ supported: false }));
  vi.mocked(useStt).mockReturnValue(makeStt({ supported: false }));
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ClassroomScreen", () => {
  it("opens the class, shows the first step and reads its narration", async () => {
    streamOf(
      { type: "plan", plan: LESSON },
      {
        type: "board_item_failed",
        visualId: VISUAL_IDS[0],
        stepIndex: 0,
        origin: "plan",
        reason: "generation failed",
      },
    );
    render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);

    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
    expect(await screen.findByText("Board: Caption 1")).toBeVisible();
    expect(await screen.findByText("Narration for step 1 goes here.")).toBeVisible();
    expect(screen.getByRole("button", { name: /Step 2/ })).toBeVisible();
    expect(streamLessonEvents).toHaveBeenCalledTimes(1);
  });

  // The owner's complaint was that the board arrives after the text beside it. The board
  // must never be the empty half of the screen: it has the topic before the plan exists,
  // and the step rail cannot appear before it.
  it("writes on the board before the plan arrives, and never after the step rail", async () => {
    let releasePlan = (): void => undefined;
    const planArrived = new Promise<void>((resolve) => {
      releasePlan = resolve;
    });
    vi.mocked(streamLessonEvents).mockImplementation(async function* () {
      yield {
        type: "plan_started",
        lessonId: LESSON.lessonId,
        topic: "Photosynthesis",
        level: "primary",
      } as LessonEvent;
      await planArrived;
      yield { type: "plan", plan: LESSON };
    });
    render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);

    expect(await screen.findByText("Writing: Photosynthesis")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Step 2/ })).not.toBeInTheDocument();

    releasePlan();
    expect(await screen.findByRole("button", { name: /Step 2/ })).toBeVisible();
    expect(screen.getByText(`Writing: ${LESSON.steps[0]?.title}`)).toBeVisible();
  });

  it("explains a refused topic without offering a pointless retry", async () => {
    streamOf({ type: "error", code: "topic_not_allowed", message: "Not for kids." });
    render(<ClassroomScreen topic="Something unsafe" level="primary" lang="en" />);

    expect(await screen.findByText("Aria can't teach that one")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try another topic" })).toHaveAttribute("href", "/");
  });

  it("lets the student retry after a network failure", async () => {
    vi.mocked(streamLessonEvents).mockImplementation(() =>
      failingStream(new NetworkError("offline")),
    );
    render(<ClassroomScreen topic="Volcanoes" level="middle" lang="en" />);

    const retry = await screen.findByRole("button", { name: "Try again" });
    // Scoped to the overlay: the stage grid stays MOUNTED behind the error slate now (that is what
    // keeps the board's iframe alive across a retry), and it carries its own empty `role="alert"`
    // field. In a browser that one is inert and out of the accessibility tree; Testing Library does
    // not honour `inert`, so the query says which alert it means rather than assuming there is one.
    const overlay = within(screen.getByTestId("stage-overlay"));
    expect(overlay.getByRole("alert")).toHaveTextContent(/internet/i);

    streamOf({ type: "plan", plan: LESSON });
    fireEvent.click(retry);
    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
  });

  /**
   * The explicit test timeout is what makes the `waitFor` below reportable. Both were 5 s, so the
   * test died as a bare `TestTimeoutError` before `waitFor` could say what it had been waiting for —
   * which is exactly how this surfaced on CI and told us nothing useful.
   */
  it("asks the API to redraw a picture that crashed in the browser", async () => {
    const item = boardItem({ stepIndex: 0 });
    vi.mocked(streamLessonEvents).mockImplementation(({ path }) =>
      (async function* (): AsyncGenerator<LessonEvent> {
        if (path === "/v1/lessons") {
          yield { type: "plan", plan: LESSON };
          yield { type: "board_item", item };
        }
        yield { type: "done" };
      })(),
    );
    render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);

    fireEvent.click(await screen.findByRole("button", { name: "Crash picture" }));

    await waitFor(
      () =>
        expect(streamLessonEvents).toHaveBeenCalledWith(
          expect.objectContaining({
            path: `/v1/lessons/${LESSON.lessonId}/steps/0/repair`,
            // `visualId` is what the server resolves the picture by; the index in the path is
            // the old address, kept until task 1.9 reshapes the route.
            body: {
              errorMessage: "ReferenceError: boom",
              visualId: item.visualId,
              origin: "plan",
              style: item.style,
            },
          }),
        ),
      /**
       * This measures WHETHER the repair is requested, never how fast — speed belongs to the 1.1
       * benchmark harness. The deadline is generous on purpose: this suite builds a jsdom per file
       * across 46 files, over half of all tracked time, and on an 8-core CI runner that starves a
       * body which takes ~0.4 s in isolation. It was 1 s (failed ~1 run in 3), then 5 s, and still
       * timed out on CI once three more test files were added.
       *
       * The root cause is the per-file jsdom, not this assertion — and it has since been ATTACKED
       * rather than accepted: the 25 test files that need no DOM now run in the node environment,
       * which cut jsdom time by 30% and stopped this case failing (see `vitest.config.ts`). The
       * deadline stays generous anyway, because a CI runner is slower than the machine that
       * measurement was taken on. It is headroom now, not a workaround.
       */
      { timeout: 15_000 },
    );
  }, 30_000);
});
