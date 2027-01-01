import { describe, expect, it } from "vitest";
import {
  ExchangeTurnSchema,
  LessonSnapshotSchema,
  MAX_STORED_ITEMS,
  StoredLessonSchema,
} from "./resume";

const turn = (overrides: Record<string, unknown> = {}) => ({
  question: "Why are leaves green?",
  answer: "Chlorophyll reflects green light.",
  caption: "Chlorophyll reflects green",
  visualBrief: "A leaf with its chloroplasts",
  ...overrides,
});

const item = (n: number) => ({
  visualId: `9a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c${String(n).padStart(2, "0")}`,
  stepIndex: 0,
  origin: "plan",
  lang: "en",
  style: "flat_vector",
  body: { format: "html", kind: "svg", html: "<svg/>" },
});

describe("ExchangeTurnSchema", () => {
  it("accepts a whole exchange", () => {
    expect(ExchangeTurnSchema.parse(turn())).toMatchObject({
      caption: "Chlorophyll reflects green",
    });
  });

  it("accepts an answer with no picture, which has no brief", () => {
    expect(ExchangeTurnSchema.parse(turn({ visualBrief: null })).visualBrief).toBeNull();
  });

  /**
   * The bound that matters most: a stored answer must never fail the schema that reads it back.
   * `TutorAnswerSchema.narration` is 1500, so this one is 1500 — not a round number chosen here.
   */
  it("accepts an answer at the length the tutor schema allows", () => {
    expect(() => ExchangeTurnSchema.parse(turn({ answer: "x".repeat(1500) }))).not.toThrow();
    expect(() => ExchangeTurnSchema.parse(turn({ answer: "x".repeat(1501) }))).toThrow();
  });

  it("rejects an empty field rather than storing a blank", () => {
    expect(() => ExchangeTurnSchema.parse(turn({ caption: "" }))).toThrow();
    expect(() => ExchangeTurnSchema.parse(turn({ visualBrief: "" }))).toThrow();
  });

  it("rejects a missing caption, because the field exists to stop one being invented", () => {
    const withoutCaption: Record<string, unknown> = turn();
    delete withoutCaption.caption;
    expect(() => ExchangeTurnSchema.parse(withoutCaption)).toThrow();
  });
});

describe("StoredLessonSchema", () => {
  const stored = (overrides: Record<string, unknown> = {}) => ({
    plan: {
      lessonId: "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b01",
      topic: "Photosynthesis",
      title: "How plants make food",
      summary: "Plants turn light into sugar.",
      steps: [
        {
          index: 0,
          title: "The sun",
          narration: "Sunlight reaches the leaf.",
          caption: "Sunlight arrives",
          visualBrief: "The sun above a leaf",
          visualKind: "svg",
          style: "flat_vector",
          labels: [],
        },
        {
          index: 1,
          title: "The leaf",
          narration: "The leaf catches the light.",
          caption: "The leaf catches light",
          visualBrief: "A leaf in close-up",
          visualKind: "svg",
          style: "flat_vector",
          labels: [],
        },
      ],
    },
    level: "primary",
    lang: "en",
    style: "auto",
    history: [],
    items: [],
    expiresAt: 1_700_000_000_000,
    ...overrides,
  });

  it("accepts a complete record", () => {
    expect(StoredLessonSchema.parse(stored()).lang).toBe("en");
  });

  /** A record on disk is untrusted input, so the caps are enforced on the way back in too. */
  it("rejects more pictures than one lesson may hold", () => {
    const items = Array.from({ length: MAX_STORED_ITEMS }, (_unused, n) => item(n + 1));
    expect(() => StoredLessonSchema.parse(stored({ items }))).not.toThrow();
    expect(() => StoredLessonSchema.parse(stored({ items: [...items, item(99)] }))).toThrow();
  });

  it("rejects more exchanges than the store keeps", () => {
    const history = Array.from({ length: 4 }, () => turn());
    expect(() => StoredLessonSchema.parse(stored({ history }))).not.toThrow();
    expect(() => StoredLessonSchema.parse(stored({ history: [...history, turn()] }))).toThrow();
  });

  /** A pending record is never persisted: there is nothing to resume until a plan exists. */
  it("rejects a record with no plan", () => {
    expect(() => StoredLessonSchema.parse(stored({ plan: null }))).toThrow();
  });
});

describe("LessonSnapshotSchema", () => {
  const frame = { type: "done" } as const;

  it("needs at least one event, because an empty replay is not a class", () => {
    expect(() => LessonSnapshotSchema.parse({ events: [], history: [] })).toThrow();
  });

  /**
   * 50 is 1 header + 8 steps (`LessonPlanSchema.steps` is `.max(8)`) + 1 plan + 12 items + up to
   * 8 synthesised failures. An unbounded array here would be an unbounded response.
   */
  it("caps the replay at the longest class that can exist", () => {
    const events = Array.from({ length: 50 }, () => frame);
    expect(() => LessonSnapshotSchema.parse({ events, history: [] })).not.toThrow();
    expect(() => LessonSnapshotSchema.parse({ events: [...events, frame], history: [] })).toThrow();
  });
});
