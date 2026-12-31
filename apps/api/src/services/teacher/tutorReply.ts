import type { LangCode, Level, LessonPlan } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { TUTOR_SYSTEM, tutorPrompt, type ExchangeTurn } from "./prompts/tutor";
import { TutorAnswerSchema, type TutorAnswer } from "./schemas";

export interface TutorReplyInput {
  plan: LessonPlan;
  level: Level;
  lang: LangCode;
  stepIndex: number;
  question: string;
  history: ExchangeTurn[];
  deeper: boolean;
}

/** "Explain deeper" escalates from the fast tier to the planner (thinking) tier. */
export function replyToQuestion(
  llm: LlmProvider,
  input: TutorReplyInput,
  signal?: AbortSignal,
): Promise<TutorAnswer> {
  return llm.generateStructured({
    tier: input.deeper ? "planner" : "tutor",
    system: TUTOR_SYSTEM,
    prompt: tutorPrompt(
      input.plan,
      input.level,
      input.lang,
      input.stepIndex,
      input.question,
      input.history,
      input.deeper,
    ),
    maxTokens: 1500,
    // A quick answer should start speaking; only "explain deeper" is worth deliberating on.
    reasoning: input.deeper ? "medium" : "none",
    schema: TutorAnswerSchema,
    schemaName: "teacher_answer",
    schemaDescription: "The teacher's spoken answer, board caption, and an optional new picture.",
    ...(signal ? { signal } : {}),
  });
}
