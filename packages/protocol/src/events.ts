import { z } from "zod";
import { BoardItemSchema, VisualOriginSchema } from "./board";
import { LangCodeSchema } from "./language";
import {
  LessonPlanSchema,
  LessonStepSchema,
  LevelSchema,
  MAX_STEP_INDEX,
  StepVisualSchema,
} from "./lesson";
import { boundedText } from "./sanitize";
import { StyleChoiceSchema } from "./styles";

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
    /** Announced at t=0 so the client can set the board's language before any content arrives. */
    lang: LangCodeSchema,
    /**
     * The lesson-level choice, announced with the lesson so the classroom style control has a
     * value before any picture exists. It is a CHOICE, so it can be "auto" — what each step was
     * actually drawn in lives on the board item.
     */
    style: StyleChoiceSchema,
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
    stepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
    reason: boundedText(1, 200),
  }),
  /**
   * A picture with a name. Replaces `step_visual`, which could only say which step a picture
   * belonged to — never which picture it was, so nothing could repair, persist or patch one.
   *
   * Added alongside rather than in place of the old pair: this commit is inert, and the client
   * keeps reading `step_visual*` until the switchover hands it the new names in one step.
   */
  z.object({ type: z.literal("board_item"), item: BoardItemSchema }),
  /**
   * Generation failed for a picture that already has an id.
   *
   * `origin` is carried here as well as on the item because a failure has no item to read it
   * from, and without it a failed answer-picture is indistinguishable from a failure of the step
   * it sits after — which would route onto that step and blank out its good picture.
   */
  z.object({
    type: z.literal("board_item_failed"),
    visualId: z.uuid(),
    stepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
    origin: VisualOriginSchema,
    reason: boundedText(1, 200),
  }),
  z.object({
    type: z.literal("answer"),
    narration: boundedText(1, 1500),
    caption: boundedText(1, 200),
    insertAfterStep: z.number().int().min(0).max(MAX_STEP_INDEX).nullable(),
    hasVisual: z.boolean(),
  }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), code: ErrorCodeSchema, message: boundedText(1, 300) }),
]);
export type LessonEvent = z.infer<typeof LessonEventSchema>;

export function encodeSse(event: LessonEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}
