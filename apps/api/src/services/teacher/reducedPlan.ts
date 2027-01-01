import {
  LessonPlanSchema,
  type LangCode,
  LessonStepSchema,
  PlanHeaderSchema,
  type LessonPlan,
  type LessonStep,
  type Level,
  type StyleChoice,
} from "@aipilot/protocol";
import { z } from "zod";
import type { LlmProvider } from "../../providers/llm/base";
import { REDUCED_SYSTEM, plannerReducedPrompt } from "./prompts/planner";

/**
 * The structural fallback (§3.3, G5/K1): when the planner cannot be reached at all, the
 * class still finishes — shorter, built around the opening beat the student has already
 * heard, and flagged `reduced` so nothing downstream mistakes it for a full plan.
 *
 * The student is not told a lie about why. The plan is smaller; the lesson is real.
 */

/** 1 or 2 further steps, so the assembled plan is 2 or 3 and satisfies `steps.min(2)`. */
export const ReducedPlanOutputSchema = PlanHeaderSchema.extend({
  steps: z
    .array(LessonStepSchema.omit({ index: true }))
    .min(1)
    .max(2),
});
export type ReducedPlanOutput = z.infer<typeof ReducedPlanOutputSchema>;

export const REDUCED_SCHEMA_NAME = "lesson_reduced_plan";

export async function buildReducedPlan(
  llm: LlmProvider,
  lessonId: string,
  topic: string,
  level: Level,
  lang: LangCode,
  opener: LessonStep,
  style: StyleChoice,
  signal?: AbortSignal,
): Promise<LessonPlan> {
  const output = await llm.generateStructured({
    tier: "opener",
    system: REDUCED_SYSTEM,
    prompt: plannerReducedPrompt(topic, level, lang, opener.narration, opener.title, style),
    // Small on purpose: this call only runs when the student is already waiting.
    maxTokens: 600,
    reasoning: "none",
    schema: ReducedPlanOutputSchema,
    schemaName: REDUCED_SCHEMA_NAME,
    schemaDescription: "A short class finishing an opening beat that is already on the board.",
    ...(signal ? { signal } : {}),
  });
  // Numbered here, as everywhere: the model is never asked for an index it could get wrong.
  const steps = [opener, ...output.steps.map((step, offset) => ({ ...step, index: offset + 1 }))];
  return LessonPlanSchema.parse({
    lessonId,
    topic,
    title: output.title,
    summary: output.summary,
    steps,
    reduced: true,
  });
}
