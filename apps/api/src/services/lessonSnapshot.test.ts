import { LessonPlanSchema, type BoardItem } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { PLAN_HEADER, PLAN_STEPS } from "../test/fixtures";
import { lessonSnapshot } from "./lessonSnapshot";
import { LessonNotFoundError, LessonStore } from "./lessonStore";

const ID = "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b01";
const VISUAL = (n: number) => `9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c${String(n).padStart(2, "0")}`;

const plan = LessonPlanSchema.parse({
  ...PLAN_HEADER,
  lessonId: ID,
  topic: "Photosynthesis",
  steps: PLAN_STEPS.map((step, index) => ({ ...step, index })),
});

function item(overrides: Partial<BoardItem> = {}): BoardItem {
  return {
    visualId: VISUAL(1),
    stepIndex: 0,
    origin: "plan",
    lang: "en",
    style: "flat_vector",
    body: { format: "html", kind: "svg", html: "<svg/>" },
    ...overrides,
  };
}

function taught(lang: "en" | "hi" = "en"): LessonStore {
  const store = new LessonStore(60_000);
  store.open(ID, "primary", lang, "auto");
  store.save(plan, "primary", lang, "auto");
  return store;
}

describe("lessonSnapshot", () => {
  it("replays the class in the order a fresh subscriber would have heard it", () => {
    const store = taught();
    store.saveItem(ID, item());
    store.saveItem(ID, item({ visualId: VISUAL(2), stepIndex: 1 }));

    const { events } = lessonSnapshot(store, ID);
    expect(events.map((event) => event.type)).toEqual([
      "plan_started",
      "plan_step",
      "plan_step",
      "plan",
      "board_item",
      "board_item",
    ]);
    // No `done`: a replay's stream is over when the response body ends.
    expect(events.some((event) => event.type === "done")).toBe(false);
  });

  it("announces the lesson as it was created, so the client needs no second rebuild path", () => {
    const { events } = lessonSnapshot(taught("hi"), ID);
    expect(events[0]).toEqual({
      type: "plan_started",
      lessonId: ID,
      topic: "Photosynthesis",
      level: "primary",
      lang: "hi",
      style: "auto",
    });
  });

  it("puts the pictures in step order, whatever order they were drawn in", () => {
    const store = taught();
    store.saveItem(ID, item({ visualId: VISUAL(2), stepIndex: 1 }));
    store.saveItem(ID, item({ visualId: VISUAL(1), stepIndex: 0 }));

    const drawn = lessonSnapshot(store, ID).events.filter((event) => event.type === "board_item");
    expect(drawn.map((event) => event.item.stepIndex)).toEqual([0, 1]);
  });

  /**
   * A step with no stored picture must say so. Saying nothing would leave the resumed class
   * showing a skeleton that spins for ever — the exact shape of the defect this task was nearly
   * shipped with, and also the honest answer for a picture the reload itself cut off.
   */
  it("reports a step with no picture as failed rather than leaving it pending", () => {
    const store = taught();
    store.saveItem(ID, item());

    const { events } = lessonSnapshot(store, ID);
    const failures = events.filter((event) => event.type === "board_item_failed");
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      stepIndex: 1,
      origin: "plan",
      reason: "Could not draw this picture",
    });
  });

  it("mints an id for a failure it synthesised, because there is no picture to name", () => {
    const first = lessonSnapshot(taught(), ID).events;
    const second = lessonSnapshot(taught(), ID).events;
    const idOf = (events: typeof first) =>
      events.find((event) => event.type === "board_item_failed")?.visualId;
    expect(idOf(first)).toMatch(/^[0-9a-f-]{36}$/);
    expect(idOf(first)).not.toBe(idOf(second));
  });

  it("says so in the lesson's language", () => {
    const store = taught("hi");
    const failure = lessonSnapshot(store, ID).events.find(
      (event) => event.type === "board_item_failed",
    );
    expect(failure).toMatchObject({ reason: "यह चित्र नहीं बन सका" });
  });

  /**
   * An answer's picture is stored so a repair can find it by id, and deliberately not replayed:
   * `placeVisual` discards a talk item when `state.answer` is null, and an answer's picture
   * without its answer means nothing on the board.
   */
  it("keeps an answer's picture out of the replay, while the store still holds it", () => {
    const store = taught();
    store.saveItem(ID, item({ visualId: VISUAL(9), stepIndex: 1, origin: "talk" }));

    const drawn = lessonSnapshot(store, ID).events.filter((event) => event.type === "board_item");
    expect(drawn).toHaveLength(0);
    expect(store.findItem(ID, VISUAL(9))).toBeDefined();
  });

  it("carries the transcript beside the events, never as events", () => {
    const store = taught();
    store.recordExchange(ID, {
      question: "Why green?",
      answer: "Chlorophyll.",
      caption: "Chlorophyll is green",
      visualBrief: null,
    });

    const snapshot = lessonSnapshot(store, ID);
    expect(snapshot.history).toHaveLength(1);
    // Replaying `answer` would put the classroom back into answering a question from an hour ago.
    expect(snapshot.events.some((event) => event.type === "answer")).toBe(false);
  });

  it("throws for a lesson whose plan has not arrived yet", () => {
    const store = new LessonStore(60_000);
    store.open(ID, "primary", "en", "auto");
    store.saveItem(ID, item());
    // There is nothing to resume until a plan exists, and the route should answer that with the
    // same 404 as any other missing lesson.
    expect(() => lessonSnapshot(store, ID)).toThrow(LessonNotFoundError);
  });

  it("throws for a lesson that does not exist", () => {
    expect(() => lessonSnapshot(new LessonStore(60_000), ID)).toThrow(LessonNotFoundError);
  });
});
