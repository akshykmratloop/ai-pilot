import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkError } from "@/lib/api/errors";
import { streamLessonEvents, type LessonEvent } from "@/lib/sse/stream";
import { useStt, useTts } from "@/lib/voice";
import { ClassroomScreen } from "./ClassroomScreen";
import { LESSON, makeStt, makeTts } from "./usePlayer.testkit";

vi.mock("@/lib/sse/stream", () => ({ streamLessonEvents: vi.fn() }));
vi.mock("@/lib/voice", () => ({ useTts: vi.fn(), useStt: vi.fn() }));
vi.mock("./BlackboardStage", () => ({
  BlackboardStage: ({ caption }: { caption: string | null }) => <div>Board: {caption}</div>,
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
      { type: "step_visual_failed", stepIndex: 0, reason: "generation failed" },
    );
    render(<ClassroomScreen topic="Photosynthesis" level="primary" />);

    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
    expect(await screen.findByText("Board: Caption 1")).toBeVisible();
    expect(await screen.findByText("Narration for step 1 goes here.")).toBeVisible();
    expect(screen.getByRole("button", { name: /Step 2/ })).toBeVisible();
    expect(streamLessonEvents).toHaveBeenCalledTimes(1);
  });

  it("explains a refused topic without offering a pointless retry", async () => {
    streamOf({ type: "error", code: "topic_not_allowed", message: "Not for kids." });
    render(<ClassroomScreen topic="Something unsafe" level="primary" />);

    expect(await screen.findByText("Aria can't teach that one")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try another topic" })).toHaveAttribute("href", "/");
  });

  it("lets the student retry after a network failure", async () => {
    vi.mocked(streamLessonEvents).mockImplementation(() =>
      failingStream(new NetworkError("offline")),
    );
    render(<ClassroomScreen topic="Volcanoes" level="middle" />);

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent(/internet/i);

    streamOf({ type: "plan", plan: LESSON });
    fireEvent.click(retry);
    expect(await screen.findByRole("heading", { level: 1, name: LESSON.title })).toBeVisible();
  });
});
