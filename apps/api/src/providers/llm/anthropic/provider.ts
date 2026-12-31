import Anthropic from "@anthropic-ai/sdk";
import type {
  LlmProvider,
  StructuredRequest,
  TextRequest,
  TextStream,
  UsageObserver,
} from "../base";
import { InvalidModelOutputError, UpstreamError } from "../errors";
import { UnavailableLlmProvider } from "../unavailable";
import { loadAnthropicConfig, type AnthropicConfig } from "./config";
import {
  buildStructuredParams,
  buildTextParams,
  extractText,
  extractToolInput,
  isForcedToolRejection,
  usageOf,
} from "./mapper";

/**
 * `stream` is the SDK's `MessageStream`, narrowed to the two things this provider uses:
 * async iteration over raw events, and the accumulated final message that carries usage.
 * Narrowed rather than taken whole so the fake client in the tests stays small.
 */
export interface MessageStreamLike {
  [Symbol.asyncIterator](): AsyncIterator<Anthropic.MessageStreamEvent>;
  finalMessage(): Promise<Anthropic.Message>;
}

export interface MessagesClient {
  messages: {
    create(
      params: Anthropic.MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal },
    ): Promise<Anthropic.Message>;
    stream(
      params: Anthropic.MessageStreamParams,
      options?: { signal?: AbortSignal },
    ): MessageStreamLike;
  };
}

const NAME = "anthropic";

export class AnthropicLlmProvider implements LlmProvider {
  readonly name = NAME;
  private readonly autoToolModels = new Set<string>();

  constructor(
    private readonly client: MessagesClient,
    private readonly models: AnthropicConfig["models"],
  ) {}

  isAvailable(): boolean {
    return true;
  }

  /**
   * The one place a domain `attempt` becomes a concrete model id. Core asks for "fallback"
   * and never learns what it got; the ids stay inside this folder, which is the seam rule.
   */
  private modelFor(request: TextRequest): string {
    return this.models[request.attempt ?? "primary"][request.tier];
  }

  async generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    const params = buildTextParams(this.modelFor(request), request);
    const message = await this.call(params, request.signal);
    observe?.(usageOf(message)); // before the throw below: rejected output was still paid for
    const text = extractText(message);
    if (!text) throw new InvalidModelOutputError(NAME, "Model returned no text");
    return text;
  }

  async generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    const message = await this.callStructured(this.modelFor(request), request);
    observe?.(usageOf(message)); // before safeParse: a schema failure still cost output tokens
    const raw = extractToolInput(message, request.schemaName);
    const parsed = request.schema.safeParse(raw);
    if (!parsed.success) {
      throw new InvalidModelOutputError(
        NAME,
        "Model output failed schema validation",
        parsed.error,
      );
    }
    return parsed.data;
  }

  /**
   * Text deltas as they arrive, then the usage from the accumulated final message. Usage is
   * reported at the end because that is when the vendor knows it: `message_delta` carries it
   * cumulatively and `finalMessage()` is the accumulated form.
   *
   * Iteration errors are wrapped in `UpstreamError` exactly as `call` wraps them, except an
   * abort, so `classifyFailure` unwraps the same cause shape on both paths. Without the wrap
   * a mid-stream 529 would classify as permanent and the retry policy would never see it.
   */
  async *stream(request: TextRequest, observe?: UsageObserver): TextStream {
    const params = buildTextParams(this.modelFor(request), request);
    try {
      // Opened inside the try as well, so a failure at open time is wrapped exactly like a
      // failure mid-iteration instead of escaping unwrapped and classifying as permanent.
      const stream = this.client.messages.stream(
        params,
        request.signal ? { signal: request.signal } : undefined,
      );
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield event.delta.text;
        }
      }
      observe?.(usageOf(await stream.finalMessage()));
    } catch (error) {
      if (error instanceof Anthropic.APIUserAbortError) throw error;
      const status = error instanceof Anthropic.APIError ? ` (HTTP ${error.status ?? "n/a"})` : "";
      throw new UpstreamError(NAME, `Anthropic stream failed${status}`, error);
    }
  }

  private async callStructured<T>(
    model: string,
    request: StructuredRequest<T>,
  ): Promise<Anthropic.Message> {
    const forceTool = !this.autoToolModels.has(model);
    try {
      return await this.call(buildStructuredParams(model, request, forceTool), request.signal);
    } catch (error) {
      if (!forceTool || !(error instanceof UpstreamError) || !isForcedToolRejection(error.cause)) {
        throw error;
      }
      this.autoToolModels.add(model);
      return this.call(buildStructuredParams(model, request, false), request.signal);
    }
  }

  private async call(
    params: Anthropic.MessageCreateParamsNonStreaming,
    signal: AbortSignal | undefined,
  ): Promise<Anthropic.Message> {
    try {
      return await this.client.messages.create(params, signal ? { signal } : undefined);
    } catch (error) {
      if (error instanceof Anthropic.APIUserAbortError) throw error;
      const status = error instanceof Anthropic.APIError ? ` (HTTP ${error.status ?? "n/a"})` : "";
      throw new UpstreamError(NAME, `Anthropic request failed${status}`, error);
    }
  }
}

export function createAnthropicProvider(env: Record<string, string | undefined>): LlmProvider {
  const config = loadAnthropicConfig(env);
  if (!config.apiKey) return new UnavailableLlmProvider(NAME, "ANTHROPIC_API_KEY is not set");
  const client = new Anthropic({
    apiKey: config.apiKey,
    timeout: config.timeoutMs,
    maxRetries: config.maxRetries,
  });
  return new AnthropicLlmProvider(client, config.models);
}
