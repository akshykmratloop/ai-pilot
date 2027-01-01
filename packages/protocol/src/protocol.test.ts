import { describe, expect, it } from "vitest";
import {
  AskQuestionRequestSchema,
  CreateLessonRequestSchema,
  LessonEventSchema,
  LessonPlanSchema,
  RepairVisualRequestSchema,
  cleanText,
  encodeSse,
} from "./index";

const step = (index: number) => ({
  index,
  title: `Step ${index}`,
  narration: "Plants make food from light.",
  caption: "Light becomes food",
  visualBrief: "A leaf with arrows for sunlight, water and CO2",
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
});

// The sanitizer's own suite is sanitize.test.ts. These two stay here because they are
// what the schemas below rely on: cleaning happens, and it does not remove bracket text.
describe("cleanText", () => {
  it("normalizes whitespace and keeps bracket text as text", () => {
    expect(cleanText("  <b>Hi</b>\u0000  there \t ")).toBe("<b>Hi</b> there");
  });

  it("keeps a script payload as inert text rather than fabricating a tag", () => {
    expect(cleanText("<script>alert(1)</script>Sun")).toBe("<script>alert(1)</script>Sun");
  });
});

describe("CreateLessonRequestSchema", () => {
  it("accepts a topic and defaults the level and language", () => {
    const parsed = CreateLessonRequestSchema.parse({ topic: "  Photosynthesis " });
    expect(parsed).toEqual({
      topic: "Photosynthesis",
      level: "primary",
      lang: "en",
      // Defaulted like the other two: a student who never opened the picker gets "auto",
      // which is the AI choosing a style per step (E2), not a style nobody asked for.
      style: "auto",
    });
  });

  it("takes a language it teaches and refuses one it does not", () => {
    const hindi = CreateLessonRequestSchema.safeParse({ topic: "प्रकाश संश्लेषण", lang: "hi" });
    expect(hindi.success && hindi.data.lang).toBe("hi");
    expect(
      CreateLessonRequestSchema.safeParse({ topic: "Photosynthesis", lang: "ur" }).success,
    ).toBe(false);
  });

  it("enforces min and max boundaries", () => {
    expect(CreateLessonRequestSchema.safeParse({ topic: "a" }).success).toBe(false);
    expect(CreateLessonRequestSchema.safeParse({ topic: "ab" }).success).toBe(true);
    expect(CreateLessonRequestSchema.safeParse({ topic: "x".repeat(200) }).success).toBe(true);
    expect(CreateLessonRequestSchema.safeParse({ topic: "x".repeat(201) }).success).toBe(false);
  });

  // '<b></b>' is now 7 characters of ordinary text and a legitimate topic ("what does
  // <b></b> mean?" is a real question a student types). What must still fail is a topic
  // with no visible content once invisibles and whitespace are gone.
  it("accepts markup-shaped text but rejects a topic with nothing visible in it", () => {
    expect(CreateLessonRequestSchema.parse({ topic: "<b></b>" }).topic).toBe("<b></b>");
    expect(CreateLessonRequestSchema.safeParse({ topic: "  \u200B\uFEFF " }).success).toBe(false);
    expect(CreateLessonRequestSchema.safeParse({ topic: "\u202E" }).success).toBe(false);
  });

  it("rejects an unknown level", () => {
    expect(CreateLessonRequestSchema.safeParse({ topic: "Gravity", level: "phd" }).success).toBe(
      false,
    );
  });
});

describe("AskQuestionRequestSchema", () => {
  it("validates step index bounds and defaults deeper=false", () => {
    const ok = AskQuestionRequestSchema.parse({
      question: "Why is it green?",
      currentStepIndex: 0,
    });
    expect(ok.deeper).toBe(false);
    expect(
      AskQuestionRequestSchema.safeParse({ question: "Why?", currentStepIndex: -1 }).success,
    ).toBe(false);
    expect(
      AskQuestionRequestSchema.safeParse({ question: "Why?", currentStepIndex: 21 }).success,
    ).toBe(false);
  });
});

describe("RepairVisualRequestSchema", () => {
  // A repair must name the picture it redraws, so every case below carries an identity.
  const named = (errorMessage: string) => ({
    errorMessage,
    visualId: "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21",
    origin: "plan" as const,
  });

  it("accepts sanitized error messages from 1 to 500 chars", () => {
    const ok = RepairVisualRequestSchema.parse(named("ReferenceError: x is not defined"));
    expect(ok.errorMessage).toBe("ReferenceError: x is not defined");
    expect(RepairVisualRequestSchema.safeParse(named("")).success).toBe(false);
    expect(RepairVisualRequestSchema.safeParse(named("x")).success).toBe(true);
    const max500 = "x".repeat(500);
    expect(RepairVisualRequestSchema.safeParse(named(max500)).success).toBe(true);
    const max501 = "x".repeat(501);
    expect(RepairVisualRequestSchema.safeParse(named(max501)).success).toBe(false);
  });

  // The identity is required, not optional: a repair that cannot say which picture it means
  // is the state this task exists to end, so it is rejected rather than guessed at.
  it("requires a well-formed visualId and a servable origin", () => {
    expect(
      RepairVisualRequestSchema.safeParse({ errorMessage: "Error", origin: "plan" }).success,
    ).toBe(false);
    expect(
      RepairVisualRequestSchema.safeParse({ ...named("Error"), visualId: "not-a-uuid" }).success,
    ).toBe(false);
    expect(RepairVisualRequestSchema.safeParse({ ...named("Error"), origin: "talk" }).success).toBe(
      true,
    );
    // A real origin elsewhere in the catalog, but one no producer can serve in 1.3b.
    expect(
      RepairVisualRequestSchema.safeParse({ ...named("Error"), origin: "sketch" }).success,
    ).toBe(false);
  });

  // A browser error message is the one field an attacker controls most directly, and it
  // routinely contains real angle brackets ("Unexpected token '<'"). It is kept verbatim
  // and neutralised at the prompt boundary instead, where it cannot destroy the message.
  it("trims and cleans error messages without eating their brackets", () => {
    const parsed = RepairVisualRequestSchema.parse(
      named("  <script>alert(1)</script>Error happened "),
    );
    expect(parsed.errorMessage).toBe("<script>alert(1)</script>Error happened");
    expect(RepairVisualRequestSchema.parse(named("Unexpected token '<'")).errorMessage).toBe(
      "Unexpected token '<'",
    );
    expect(RepairVisualRequestSchema.parse(named("a\u0000b\u200Bc")).errorMessage).toBe("abc");
  });
});

describe("LessonPlanSchema", () => {
  const plan = (steps: unknown[]) => ({
    lessonId: "6f1c1a52-8d34-4c53-9d1c-0f6f0d2a9b11",
    topic: "Photosynthesis",
    title: "How plants make food",
    summary: "Plants turn light into sugar.",
    steps,
  });

  it("requires between 2 and 8 steps", () => {
    expect(LessonPlanSchema.safeParse(plan([step(0)])).success).toBe(false);
    expect(LessonPlanSchema.safeParse(plan([step(0), step(1)])).success).toBe(true);
    const nine = Array.from({ length: 9 }, (_, i) => step(i));
    expect(LessonPlanSchema.safeParse(plan(nine)).success).toBe(false);
  });
});

describe("LessonEventSchema + encodeSse", () => {
  it("round-trips a done event as an SSE frame", () => {
    const event = LessonEventSchema.parse({ type: "done" });
    expect(encodeSse(event)).toBe('event: done\ndata: {"type":"done"}\n\n');
  });

  it("rejects an unknown event type", () => {
    expect(LessonEventSchema.safeParse({ type: "nope" }).success).toBe(false);
  });

  it("requires hasVisual on answer events and sanitizes their text", () => {
    const base = { type: "answer", narration: "<i>Great</i>  question", caption: "Why green?" };
    expect(LessonEventSchema.safeParse({ ...base, insertAfterStep: null }).success).toBe(false);
    const parsed = LessonEventSchema.parse({ ...base, insertAfterStep: 1, hasVisual: true });
    // Whitespace collapses; the brackets are left for React to render as text.
    expect(parsed).toMatchObject({ narration: "<i>Great</i> question", hasVisual: true });
  });

  it("sanitizes the topic on plan_started and demands a real lesson id", () => {
    const base = {
      type: "plan_started",
      topic: " \u202EPhotosynthesis\u200B ",
      level: "primary",
      lang: "en",
      style: "auto",
    };
    expect(LessonEventSchema.safeParse({ ...base, lessonId: "not-a-uuid" }).success).toBe(false);
    const parsed = LessonEventSchema.parse({
      ...base,
      lessonId: "11111111-2222-4333-8444-555555555555",
    });
    // The bidi override and the zero-width space are gone; the word itself is untouched.
    expect(parsed).toMatchObject({ topic: "Photosynthesis", level: "primary", lang: "en" });
  });

  /**
   * Unlike the request, the event has NO default: the server always knows the language by the
   * time it announces the lesson, so a `plan_started` without one is a server bug and should
   * fail loudly rather than silently teach in English.
   */
  it("requires a language on plan_started rather than defaulting one", () => {
    const withoutLang = {
      type: "plan_started",
      topic: "Photosynthesis",
      level: "primary",
      lessonId: "11111111-2222-4333-8444-555555555555",
    };
    expect(LessonEventSchema.safeParse(withoutLang).success).toBe(false);
  });

  it("rejects oversized visual html", () => {
    const html = "x".repeat(120_001);
    const result = LessonEventSchema.safeParse({
      type: "step_visual",
      visual: { stepIndex: 0, kind: "svg", html },
    });
    expect(result.success).toBe(false);
  });
});
