export type LlmErrorCode =
  "provider_unavailable" | "upstream_error" | "invalid_model_output" | "budget_exceeded";

export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    readonly provider: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ProviderUnavailableError extends LlmError {
  constructor(provider: string, reason: string) {
    super("provider_unavailable", provider, `LLM provider "${provider}" unavailable: ${reason}`);
  }
}

export class UpstreamError extends LlmError {
  constructor(provider: string, message: string, cause?: unknown) {
    super("upstream_error", provider, message, { cause });
  }
}

export class InvalidModelOutputError extends LlmError {
  constructor(provider: string, message: string, cause?: unknown) {
    super("invalid_model_output", provider, message, { cause });
  }
}
