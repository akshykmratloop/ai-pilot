import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runLlmProviderContract } from "../contract";
import { InvalidModelOutputError, UpstreamError } from "../errors";
import { AnthropicLlmProvider, type MessagesClient } from "./provider";

const MODELS = { planner: "plan-model", visual: "visual-model", tutor: "tutor-model" };

function message(content: unknown[]): Anthropic.Message {
  return { id: "m1", type: "message", role: "assistant", content, model: "x" } as Anthropic.Message;
}

function stubClient(
  onCreate: (params: Anthropic.MessageCreateParamsNonStreaming) => Anthropic.Message,
): MessagesClient & { seen: Anthropic.MessageCreateParamsNonStreaming[] } {
  const seen: Anthropic.MessageCreateParamsNonStreaming[] = [];
  return {
    seen,
    messages: {
      create: async (params) => {
        seen.push(params);
        return onCreate(params);
      },
    },
  };
}

const okClient = () =>
  stubClient((params) =>
    params.tools
      ? message([{ type: "tool_use", id: "t", name: "answer_tool", input: { answer: "hi" } }])
      : message([{ type: "text", text: "<svg/>" }]),
  );

runLlmProviderContract(
  "anthropic (stub client)",
  () => new AnthropicLlmProvider(okClient(), MODELS),
);

describe("AnthropicLlmProvider", () => {
  const request = {
    tier: "planner" as const,
    system: "s",
    prompt: "p",
    maxTokens: 50,
    schema: z.object({ answer: z.string() }),
    schemaName: "answer_tool",
    schemaDescription: "d",
  };

  it("maps tiers to configured models and forces the tool", async () => {
    const client = okClient();
    await new AnthropicLlmProvider(client, MODELS).generateStructured(request);
    expect(client.seen[0]?.model).toBe("plan-model");
    expect(client.seen[0]?.tool_choice).toEqual({ type: "tool", name: "answer_tool" });
  });

  it("maps vendor failures to UpstreamError", async () => {
    const client = stubClient(() => {
      throw new Error("boom");
    });
    await expect(
      new AnthropicLlmProvider(client, MODELS).generateText(request),
    ).rejects.toBeInstanceOf(UpstreamError);
  });

  it("rejects model output that fails the schema", async () => {
    const client = stubClient(() =>
      message([{ type: "tool_use", id: "t", name: "answer_tool", input: { answer: 5 } }]),
    );
    await expect(
      new AnthropicLlmProvider(client, MODELS).generateStructured(request),
    ).rejects.toBeInstanceOf(InvalidModelOutputError);
  });
});
