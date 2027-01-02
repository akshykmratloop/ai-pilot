// A value import, not a type-only one: the stub throws the SDK's real `APIUserAbortError`
// so the provider's "rethrow an abort unwrapped" branch is actually exercised.
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runLlmProviderContract } from "../contract";
import { InvalidModelOutputError, UpstreamError } from "../errors";
import { AnthropicLlmProvider, type MessagesClient } from "./provider";

const MODELS = {
  primary: {
    planner: "plan-model",
    opener: "opener-model",
    visual: "visual-model",
    scene: "scene-model",
    tutor: "tutor-model",
  },
  // Distinct ids, so a test can tell which map the provider read rather than inferring it.
  fallback: {
    planner: "plan-model-old",
    opener: "opener-model-old",
    visual: "visual-model-old",
    scene: "scene-model-old",
    tutor: "tutor-model-old",
  },
};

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
      // Streams the same message `onCreate` would have returned, one text delta per word,
      // so the shared contract suite exercises the real event-filtering path above.
      stream: (params, options) => {
        const message = onCreate(params as Anthropic.MessageCreateParamsNonStreaming);
        const text = message.content
          .map((block) => (block.type === "text" ? block.text : ""))
          .join("");
        return {
          async *[Symbol.asyncIterator]() {
            if (options?.signal?.aborted === true) throw new Anthropic.APIUserAbortError();
            for (const piece of text.split(/(?<=\s)/)) {
              if (piece.length > 0) {
                yield {
                  type: "content_block_delta",
                  index: 0,
                  delta: { type: "text_delta", text: piece },
                } as Anthropic.MessageStreamEvent;
              }
            }
          },
          finalMessage: async () => message,
        };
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

  /**
   * The other half of the fallback hop. Core asks for `attempt: "fallback"` — a domain word
   * — and this is the only place it becomes a model id, which is what keeps Anthropic's ids
   * out of `retrying.ts`.
   */
  it("serves the fallback attempt from the second model map", async () => {
    const client = okClient();
    const provider = new AnthropicLlmProvider(client, MODELS);
    await provider.generateStructured({ ...request, attempt: "fallback" });
    await provider.generateText({ ...request, tier: "visual", attempt: "fallback" });

    expect(client.seen.map((params) => params.model)).toEqual([
      "plan-model-old",
      "visual-model-old",
    ]);
  });

  it("treats an unset attempt as the primary model", async () => {
    const client = okClient();
    await new AnthropicLlmProvider(client, MODELS).generateText({ ...request, tier: "tutor" });
    expect(client.seen[0]?.model).toBe("tutor-model");
  });

  describe("a model that rejects forced tool use", () => {
    const rejection = () =>
      Object.assign(
        new Error('400 tool_choice: type "tool" and "any" are not supported for this model.'),
        { status: 400 },
      );

    const pickyClient = () =>
      stubClient((params) => {
        if (params.tool_choice?.type === "tool") throw rejection();
        return message([
          { type: "tool_use", id: "t", name: "answer_tool", input: { answer: "hi" } },
        ]);
      });

    it("retries once with auto tool choice and an explicit instruction", async () => {
      const client = pickyClient();
      const result = await new AnthropicLlmProvider(client, MODELS).generateStructured(request);
      expect(result).toEqual({ answer: "hi" });
      expect(client.seen.map((params) => params.tool_choice?.type)).toEqual(["tool", "auto"]);
      expect(JSON.stringify(client.seen[1]?.messages)).toContain("answer_tool");
    });

    it("remembers the model and skips the forced attempt next time", async () => {
      const client = pickyClient();
      const provider = new AnthropicLlmProvider(client, MODELS);
      await provider.generateStructured(request);
      await provider.generateStructured(request);
      expect(client.seen.map((params) => params.tool_choice?.type)).toEqual([
        "tool",
        "auto",
        "auto",
      ]);
    });

    it("does not retry unrelated upstream failures", async () => {
      const client = stubClient(() => {
        throw Object.assign(new Error("400 max_tokens too large"), { status: 400 });
      });
      await expect(
        new AnthropicLlmProvider(client, MODELS).generateStructured(request),
      ).rejects.toBeInstanceOf(UpstreamError);
      expect(client.seen).toHaveLength(1);
    });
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
