import type { LlmProvider, StructuredRequest, TextRequest } from "../base";
import { InvalidModelOutputError } from "../errors";

export type StructuredResponder = (request: StructuredRequest<unknown>) => unknown;
export type TextResponder = (request: TextRequest) => string;

/** Deterministic in-memory provider so core tests never touch the network. */
export class FakeLlmProvider implements LlmProvider {
  readonly name = "fake";
  readonly calls: Array<TextRequest | StructuredRequest<unknown>> = [];

  constructor(
    private readonly structured: StructuredResponder = () => ({}),
    private readonly text: TextResponder = () => "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
    private readonly available = true,
  ) {}

  isAvailable(): boolean {
    return this.available;
  }

  async generateText(request: TextRequest): Promise<string> {
    this.calls.push(request);
    return this.text(request);
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<T> {
    this.calls.push(request as StructuredRequest<unknown>);
    const raw = this.structured(request as StructuredRequest<unknown>);
    const parsed = request.schema.safeParse(raw);
    if (!parsed.success) {
      throw new InvalidModelOutputError(this.name, "Fake output failed schema", parsed.error);
    }
    return parsed.data;
  }
}
