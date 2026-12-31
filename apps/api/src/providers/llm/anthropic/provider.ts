import Anthropic from "@anthropic-ai/sdk";
import type { LlmProvider, StructuredRequest, TextRequest, UsageObserver } from "../base";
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

export interface MessagesClient {
  messages: {
    create(
      params: Anthropic.MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal },
    ): Promise<Anthropic.Message>;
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

  async generateText(request: TextRequest, observe?: UsageObserver): Promise<string> {
    const params = buildTextParams(this.models[request.tier], request);
    const message = await this.call(params, request.signal);
    observe?.(usageOf(message)); // before the throw below: rejected output was still paid for
    const text = extractText(message);
    if (!text) throw new InvalidModelOutputError(NAME, "Model returned no text");
    return text;
  }

  async generateStructured<T>(request: StructuredRequest<T>, observe?: UsageObserver): Promise<T> {
    const message = await this.callStructured(this.models[request.tier], request);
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
