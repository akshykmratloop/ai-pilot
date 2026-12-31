import type { LessonEvent, LessonStep } from "@aipilot/protocol";

/** Lesson-event fixtures for tests that drive a stream directly, without a route. */
export const LESSON_ID = "11111111-2222-4333-8444-555555555555";

export const eventStep = (index: number): LessonStep => ({
  index,
  title: `Step ${index}`,
  narration: "Plants make food from light.",
  caption: "Light becomes food",
  visualBrief: "A leaf with arrows",
  visualKind: "svg",
});

export const planStartedEvent: LessonEvent = {
  type: "plan_started",
  lessonId: LESSON_ID,
  topic: "Photosynthesis",
  level: "primary",
};

export const planEvent: LessonEvent = {
  type: "plan",
  plan: {
    lessonId: LESSON_ID,
    topic: "Photosynthesis",
    title: "How plants make food",
    summary: "Plants turn light into sugar.",
    steps: [eventStep(0), eventStep(1)],
  },
};

export const planStepEvent = (index: number): LessonEvent => ({
  type: "plan_step",
  step: eventStep(index),
});

export const visualEvent = (stepIndex: number): LessonEvent => ({
  type: "step_visual",
  visual: { stepIndex, kind: "svg", html: "<svg viewBox='0 0 2 2'></svg>" },
});

export const visualFailedEvent = (stepIndex: number): LessonEvent => ({
  type: "step_visual_failed",
  stepIndex,
  reason: "Could not draw this step",
});

export async function* emitEvents(...events: LessonEvent[]): AsyncGenerator<LessonEvent> {
  for (const event of events) yield event;
}

export async function drainEvents(events: AsyncGenerator<LessonEvent>): Promise<LessonEvent[]> {
  const out: LessonEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}
