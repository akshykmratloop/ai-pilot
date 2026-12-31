import {
  LessonPlanSchema,
  PlannerOutputSchema,
  type Level,
  type LessonPlan,
} from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { PLANNER_SYSTEM, plannerPrompt } from "./prompts/planner";

/** The caller owns `lessonId`: it is announced in `plan_started` before this call returns. */
export async function planLesson(
  llm: LlmProvider,
  lessonId: string,
  topic: string,
  level: Level,
  signal?: AbortSignal,
): Promise<LessonPlan> {
  const output = await llm.generateStructured({
    tier: "planner",
    system: PLANNER_SYSTEM,
    prompt: plannerPrompt(topic, level),
    maxTokens: 4000,
    // Low effort measured at zero thinking tokens with no loss of plan structure.
    reasoning: "low",
    schema: PlannerOutputSchema,
    schemaName: "lesson_plan",
    schemaDescription:
      "A short live blackboard class as ordered steps with narration and visual briefs.",
    ...(signal ? { signal } : {}),
  });
  // Indices are server-owned: never trust the model's numbering.
  const steps = output.steps.map((step, index) => ({ ...step, index }));
  return LessonPlanSchema.parse({ ...output, steps, lessonId, topic });
}
