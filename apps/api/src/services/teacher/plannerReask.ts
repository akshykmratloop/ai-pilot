import { LessonStepSchema, type LangCode, type LessonStep, type Level } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { PLANNER_SYSTEM, plannerLengthRetryPrompt, type StepField } from "./prompts/planner";

/** Asked for without an index: numbering is server-owned, here as everywhere else. */
export const StepRetryOutputSchema = LessonStepSchema.omit({ index: true });

export const STEP_RETRY_SCHEMA_NAME = "lesson_step_retry";

/**
 * One more try at a single step whose line was the right shape at the wrong size.
 *
 * On the `opener` tier, not the planner's: this call blocks the lines behind it, so it is
 * put on the fast model.
 *
 * It throws on failure rather than returning null. The caller holds the logger and already
 * has a skip path for a step it cannot use, so swallowing the error here would only hide
 * which recovery failed and why.
 */
export async function reaskStep(
  llm: LlmProvider,
  topic: string,
  level: Level,
  lang: LangCode,
  fields: readonly StepField[],
  signal?: AbortSignal,
): Promise<LessonStep> {
  const output = await llm.generateStructured({
    tier: "opener",
    system: PLANNER_SYSTEM,
    prompt: plannerLengthRetryPrompt(topic, level, lang, fields),
    maxTokens: 600,
    reasoning: "none",
    schema: StepRetryOutputSchema,
    schemaName: STEP_RETRY_SCHEMA_NAME,
    schemaDescription: "One step of a class, rewritten to fit every length limit.",
    ...(signal ? { signal } : {}),
  });
  // A placeholder index, replaced by the stream's own positional numbering.
  return LessonStepSchema.parse({ ...output, index: 1 });
}
