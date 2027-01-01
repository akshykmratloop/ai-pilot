import {
  LessonStepSchema,
  type LangCode,
  type LessonStep,
  type Level,
  type StyleChoice,
} from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { OPENER_SYSTEM, openerPrompt } from "./prompts/opener";
import { resolveStyle } from "./styles/registry";

/** The opener writes one step, so it is asked for one step — never a plan with one entry. */
export const OpenerOutputSchema = LessonStepSchema.omit({ index: true });

/**
 * Step 0, from the fast model, running at the same time as the plan.
 *
 * This is the call the whole first-picture figure rests on: its step is emitted as
 * `plan_step` and its picture starts drawing while the planner is still writing steps 1..N.
 */
export async function writeOpener(
  llm: LlmProvider,
  topic: string,
  level: Level,
  lang: LangCode,
  style: StyleChoice,
  signal?: AbortSignal,
): Promise<LessonStep> {
  const output = await llm.generateStructured({
    tier: "opener",
    system: OPENER_SYSTEM,
    prompt: openerPrompt(topic, level, lang, style),
    // Small on purpose: one step, and every token here is first-picture latency.
    maxTokens: 600,
    reasoning: "none",
    schema: OpenerOutputSchema,
    schemaName: "lesson_opener",
    schemaDescription: "The opening beat of the class: its narration, caption and picture brief.",
    ...(signal ? { signal } : {}),
  });
  // Index is server-owned, exactly as `planLesson` treats the planner's numbering. The
  // opener is step 0 by definition, so it is never read from the model.
  //
  // The style is RESOLVED here, at ingest, and never again. An explicit lesson choice beats the
  // model's pick; "auto" keeps it. Downstream — `generateVisual` included — reads `step.style`
  // and trusts it, which is what lets a restyle override the field on its way in.
  const parsed = LessonStepSchema.parse({ ...output, index: 0 });
  return { ...parsed, style: resolveStyle(style, parsed.style) };
}
