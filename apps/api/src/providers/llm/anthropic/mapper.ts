import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { ModelUsage, ReasoningEffort, StructuredRequest, TextRequest } from "../base";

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
  // `io: "input"` is not a workaround, it is the correct side of the schema.
  //
  // This JSON Schema tells the MODEL what to produce, and what the model produces is the INPUT to
  // our parse: raw text that `boundedText` (protocol `sanitize.ts:95`) then runs through
  // `.transform(cleanText)`. The output side is the cleaned value, which the model never writes.
  //
  // Converting the output side also cannot work at all: zod 4.6.7 throws "Transforms cannot be
  // represented in JSON Schema", and since every teacher schema is built from `boundedText`, the
  // default conversion failed EVERY structured call at ~4 ms with `model: null` — before any
  // network request. The fake provider never converts a schema, so the whole core suite stayed
  // green while no real lesson could be generated.
  //
  // `{ unrepresentable: "any" }` silences the same throw, and must not be used here: it emits a
  // bounded string as `{}`, telling the model nothing about the field. `mapper.test.ts` pins both
  // halves — that conversion succeeds, and that the bounds survive it.
  const inputSchema: Record<string, unknown> = {
    ...z.toJSONSchema(request.schema, { io: "input" }),
  };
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

/**
 * Vendor counters to domain numbers. `input_tokens` and `output_tokens` are typed
 * non-optional by the SDK, so they are read directly: a `?? 0` there would turn a
 * genuinely missing count into a silent zero in a measurement table. The two guards below
 * are real nullability — SDK 1.25.0 types `cache_read_input_tokens` and
 * `output_tokens_details` as `| null`.
 */
export function usageOf(message: Anthropic.Message): ModelUsage {
  const usage = message.usage;
  return {
    model: message.model,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cachedInputTokens: usage.cache_read_input_tokens ?? 0,
    reasoningTokens: usage.output_tokens_details?.thinking_tokens ?? 0,
    truncated: message.stop_reason === "max_tokens",
  };
}

export function extractToolInput(message: Anthropic.Message, toolName: string): unknown {
  const block = message.content.find(
    (item): item is Anthropic.ToolUseBlock => item.type === "tool_use" && item.name === toolName,
  );
  return block?.input;
}
