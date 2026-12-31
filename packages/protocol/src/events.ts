import { z } from "zod";
import { LessonPlanSchema, LessonStepSchema, LevelSchema, StepVisualSchema } from "./lesson";
import { boundedText } from "./sanitize";

export const ERROR_CODES = [
  "invalid_request",
  "rate_limited",
  "topic_not_allowed",
  "lesson_not_found",
  "provider_unavailable",
  "upstream_error",
  "internal_error",
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const LessonEventSchema = z.discriminatedUnion("type", [
  /**
   * Sent before any model is called, so the board can write the topic in chalk while the
   * plan is still being thought about. Carries the lesson id because the id is the
   * server's to mint and the client needs it to ask a question or resume.
   */
  z.object({
    type: z.literal("plan_started"),
    lessonId: z.uuid(),
    topic: boundedText(2, 200),
    level: LevelSchema,
  }),
  /**
   * One step, as soon as it exists. The opener owns step 0 and the planner the rest, so a
   * step can be taught while later ones are still being written. `plan` still follows with
   * the whole plan, so a client that only understands `plan` keeps working.
   */
  z.object({ type: z.literal("plan_step"), step: LessonStepSchema }),
  z.object({ type: z.literal("plan"), plan: LessonPlanSchema }),
  z.object({ type: z.literal("step_visual"), visual: StepVisualSchema }),
  z.object({
    type: z.literal("step_visual_failed"),
    stepIndex: z.number().int().min(0).max(20),
    reason: boundedText(1, 200),
  }),
  z.object({
    type: z.literal("answer"),
    narration: boundedText(1, 1500),
    caption: boundedText(1, 200),
    insertAfterStep: z.number().int().min(0).max(20).nullable(),
    hasVisual: z.boolean(),
  }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), code: ErrorCodeSchema, message: boundedText(1, 300) }),
]);
export type LessonEvent = z.infer<typeof LessonEventSchema>;

export function encodeSse(event: LessonEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}
