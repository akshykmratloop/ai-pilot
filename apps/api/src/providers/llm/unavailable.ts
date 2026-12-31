import type { LlmProvider } from "./base";
import { ProviderUnavailableError } from "./errors";

/** Registered in place of a vendor whose credentials are missing. */
export class UnavailableLlmProvider implements LlmProvider {
  constructor(
    readonly name: string,
    private readonly reason: string,
  ) {}

  isAvailable(): boolean {
    return false;
  }

  generateText(): Promise<string> {
    return Promise.reject(new ProviderUnavailableError(this.name, this.reason));
  }

  generateStructured<T>(): Promise<T> {
    return Promise.reject(new ProviderUnavailableError(this.name, this.reason));
  }
}
