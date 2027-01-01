import type { LessonEvent } from "../sse/stream";
import type { LessonPlan, LessonSnapshot } from "@aipilot/protocol";

export const mockPlan: LessonPlan = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  topic: "Photosynthesis",
  title: "How Plants Make Food",
  summary: "Learn how plants convert sunlight into energy",
  steps: [
    {
      index: 0,
      title: "Step 1",
      narration: "First step",
      caption: "Step 1 caption",
      visualBrief: "Step 1 visual",
      visualKind: "svg" as const,
      style: "flat_vector" as const,
      labels: [],
    },
    {
      index: 1,
      title: "Step 2",
      narration: "Second step",
      caption: "Step 2 caption",
      visualBrief: "Step 2 visual",
      visualKind: "canvas" as const,
      style: "flat_vector" as const,
      labels: [],
    },
  ],
};

export function createTwoStepPlan(overrides?: Partial<LessonPlan>): LessonPlan {
  return {
    ...mockPlan,
    steps: [
      mockPlan.steps[0]!,
      {
        index: 1,
        title: "Step 2",
        narration: "Second step",
        caption: "Step 2 caption",
        visualBrief: "Step 2 visual",
        visualKind: "svg" as const,
        style: "flat_vector" as const,
        labels: [],
      },
    ],
    ...overrides,
  };
}

export function mockStreamLessonEvents(plan: LessonPlan): AsyncGenerator<LessonEvent> {
  return (async function* () {
    yield { type: "plan", plan };
    yield { type: "done" };
  })();
}

/**
 * A stored class as `GET /v1/lessons/:id` replays it (task 1.12).
 *
 * The same events a fresh subscriber would have seen, in the same order, because that is exactly
 * the point of the route: a resumed class is rebuilt by the live path, so a test of a resume is a
 * test of the same reducer a live lesson drives.
 */
export function mockSnapshot(
  plan: LessonPlan = mockPlan,
  overrides: Partial<LessonSnapshot> = {},
): LessonSnapshot {
  return {
    events: [
      {
        type: "plan_started",
        lessonId: plan.lessonId,
        topic: plan.topic,
        level: "primary",
        lang: "en",
        style: "auto",
      },
      ...plan.steps.map((step) => ({ type: "plan_step" as const, step })),
      { type: "plan", plan },
    ],
    history: [],
    ...overrides,
  };
}
