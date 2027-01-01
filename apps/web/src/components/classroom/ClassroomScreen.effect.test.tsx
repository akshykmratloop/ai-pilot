import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { streamLessonEvents, type LessonEvent } from "@/lib/sse/stream";
import { useStt, useTts } from "@/lib/voice";
import { ClassroomScreen } from "./ClassroomScreen";
import { LESSON, makeStt, makeTts } from "./usePlayer.testkit";

vi.mock("@/lib/sse/stream", () => ({ streamLessonEvents: vi.fn() }));
vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));
vi.mock("boneyard-js/react", () => ({
  Skeleton: ({ name, fixture }: { name: string; fixture: React.ReactNode }) => (
    <div data-bone={name}>{fixture}</div>
  ),
  configureBoneyard: () => undefined,
}));
vi.mock("./BlackboardStage", () => ({ BlackboardStage: () => <div>Board</div> }));

beforeEach(() => {
  vi.mocked(useTts).mockReturnValue(makeTts({ supported: false }));
  vi.mocked(useStt).mockReturnValue(makeStt({ supported: false }));
  vi.mocked(streamLessonEvents).mockImplementation(async function* (): AsyncGenerator<LessonEvent> {
    yield { type: "plan", plan: LESSON };
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/**
 * `startLesson` takes an options object, and the object is built INSIDE the start effect.
 *
 * This is the one way this refactor could cost real money. `ClassroomScreen`'s effect lists
 * primitives in its dependency array; hoisting `{ topic, level }` to a `const` in the component
 * body and depending on it instead would give it a fresh identity every render, and each render
 * would then fire a fresh PAID lesson request. The assertion is on the request count, because
 * that is the thing that is billed.
 */
describe("ClassroomScreen start effect", () => {
  it("requests the lesson once, however many times the screen re-renders", async () => {
    const view = render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);
    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();

    // Same props: a re-render must not look like a new lesson.
    view.rerender(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);
    view.rerender(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);

    expect(streamLessonEvents).toHaveBeenCalledTimes(1);
  });

  it("requests a new lesson when the topic really changes", async () => {
    const view = render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);
    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();

    view.rerender(<ClassroomScreen topic="Volcanoes" level="primary" lang="en" />);

    // Two, not one: the guard above must not be a blanket "never start again".
    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
    expect(streamLessonEvents).toHaveBeenCalledTimes(2);
  });
});

/**
 * The gesture gate (deviation D7). Both tests above are the "unchanged" case: jsdom reports no
 * `navigator.userActivation`, so the lesson auto-starts exactly as it did before the gate existed.
 *
 * What is asserted here is the other branch — a deep link opened where the browser says the
 * document has never been interacted with. A lesson that began there would be silent, because no
 * browser speaks without a gesture, and a silent lesson is indistinguishable from a broken one.
 */
describe("ClassroomScreen gesture gate", () => {
  function noActivation(): void {
    Object.defineProperty(navigator, "userActivation", {
      value: { hasBeenActive: false },
      configurable: true,
    });
  }

  afterEach(() => Reflect.deleteProperty(navigator, "userActivation"));

  it("waits for a press instead of starting a lesson nobody could hear", async () => {
    noActivation();
    render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);

    expect(await screen.findByRole("button", { name: /start class/i })).toBeVisible();
    expect(streamLessonEvents).not.toHaveBeenCalled();
  });

  it("starts the lesson when the press arrives", async () => {
    noActivation();
    render(<ClassroomScreen topic="Photosynthesis" level="primary" lang="en" />);
    const start = await screen.findByRole("button", { name: /start class/i });

    fireEvent.click(start);

    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
    expect(streamLessonEvents).toHaveBeenCalledTimes(1);
  });
});
