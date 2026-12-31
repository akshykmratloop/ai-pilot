import type { LangCode, Level } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { MODERATION_SYSTEM, moderationPrompt } from "./prompts/moderation";
import { ModerationVerdictSchema, type ModerationVerdict } from "./schemas";

export function moderateText(
  llm: LlmProvider,
  kind: "topic" | "question",
  text: string,
  level: Level,
  lang: LangCode,
  signal?: AbortSignal,
): Promise<ModerationVerdict> {
  return llm.generateStructured({
    tier: "tutor",
    system: MODERATION_SYSTEM,
    prompt: moderationPrompt(kind, text, level, lang),
    maxTokens: 200,
    schema: ModerationVerdictSchema,
    schemaName: "moderation_verdict",
    schemaDescription: "Whether the text is safe to teach or answer for this age level.",
    ...(signal ? { signal } : {}),
  });
}
