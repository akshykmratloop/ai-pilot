import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { StructuredRequest, TextRequest } from "../base";

export function buildTextParams(
  model: string,
  request: TextRequest,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: [{ role: "user", content: request.prompt }],
  };
}

export function buildStructuredParams<T>(
  model: string,
  request: StructuredRequest<T>,
): Anthropic.MessageCreateParamsNonStreaming {
  const inputSchema: Record<string, unknown> = { ...z.toJSONSchema(request.schema) };
  delete inputSchema["$schema"];
  return {
    ...buildTextParams(model, request),
    tools: [
      {
        name: request.schemaName,
        description: request.schemaDescription,
        input_schema: inputSchema as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: { type: "tool", name: request.schemaName },
  };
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
