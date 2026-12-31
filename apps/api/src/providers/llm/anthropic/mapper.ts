import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ReasoningEffort, StructuredRequest, TextRequest } from "../base";

/** Measured: Haiku 4.5 answers 400 "This model does not support the effort parameter". */
const NO_EFFORT_SUPPORT = /^claude-haiku-4-5/;

type ReasoningParams = Pick<Anthropic.MessageCreateParams, "thinking" | "output_config">;

/**
 * Turns the domain-level effort into this vendor's two different knobs. Disabling
 * deliberation is what takes ~5 s of thinking out of the path to the first picture.
 */
export function reasoningParams(
  model: string,
  reasoning: ReasoningEffort | undefined,
): ReasoningParams {
  if (reasoning === undefined) return {};
  if (reasoning === "none") return { thinking: { type: "disabled" } };
  if (NO_EFFORT_SUPPORT.test(model)) return {};
  return { output_config: { effort: reasoning } };
}

export function buildTextParams(
  model: string,
  request: TextRequest,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: [{ role: "user", content: request.prompt }],
    ...reasoningParams(model, request.reasoning),
  };
}

/** Some models reject a forced tool choice; they get "auto" plus an explicit instruction instead. */
export function buildStructuredParams<T>(
  model: string,
  request: StructuredRequest<T>,
  forceTool = true,
): Anthropic.MessageCreateParamsNonStreaming {
  const inputSchema: Record<string, unknown> = { ...z.toJSONSchema(request.schema) };
  delete inputSchema["$schema"];
  const prompt = forceTool
    ? request.prompt
    : `${request.prompt}\n\nAnswer by calling the \`${request.schemaName}\` tool exactly once with the complete result.`;
  return {
    ...buildTextParams(model, request),
    messages: [{ role: "user", content: prompt }],
    tools: [
      {
        name: request.schemaName,
        description: request.schemaDescription,
        input_schema: inputSchema as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: forceTool ? { type: "tool", name: request.schemaName } : { type: "auto" },
  };
}

const FORCED_TOOL_REJECTION = /tool_choice.*not supported/i;

export function isForcedToolRejection(error: unknown): boolean {
  return (
    error instanceof Error &&
    "status" in error &&
    error.status === 400 &&
    FORCED_TOOL_REJECTION.test(error.message)
  );
}

export function extractText(message: Anthropic.Message): string {
  return message.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
}

export function extractToolInput(message: Anthropic.Message, toolName: string): unknown {
  const block = message.content.find(
    (item): item is Anthropic.ToolUseBlock => item.type === "tool_use" && item.name === toolName,
  );
  return block?.input;
}
