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
  //
  // Step 0 belongs to the opener, and this prompt says so — but a prompt is not a contract,
  // so a line the model numbered 0 is dropped as its own attempt at an opening beat. This
  // MUST happen here, before the renumbering below: afterwards every index is positional and
  // the model's claim is gone, so the same check would delete its first real step instead.
  const offered = output.steps.filter((step) => step.index !== 0);
  // Numbered from 1, leaving index 0 free for the opener to occupy in `reconcile`.
  const steps = offered.map((step, offset) => ({ ...step, index: offset + 1 }));
  return LessonPlanSchema.parse({ ...output, steps, lessonId, topic });
}
