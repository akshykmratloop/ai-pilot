import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import type {
  LlmProvider,
  StructuredRequest,
  TextRequest,
  TextStream,
} from "../providers/llm/base";
import { LessonStore } from "../services/lessonStore";
import { startApp } from "../test/http";

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const OPENER = {
  title: "The whole thing",
  narration: "First we look at the whole thing.",
  caption: "The whole thing",
  visualBrief: "Draw the whole thing",
  visualKind: "svg",
  style: "flat_vector",
  labels: [],
};

/**
 * Moderation and the opener answer; the PLANNER STREAM hangs until the request signal
 * aborts. The planner is a streamed call now, so hanging `generateStructured` would no
 * longer be hanging the call this test is about.
 */
class HangingPlannerProvider implements LlmProvider {
  readonly name = "hanging";
  readonly planStarted = deferred();
  readonly planAborted = deferred();

  isAvailable(): boolean {
    return true;
  }

  /** The step-0 picture. It fails, which is a fallback card and not this test's subject. */
  async generateText(): Promise<string> {
    throw new Error("no text expected");
  }

  stream(request: TextRequest): TextStream {
    const next = (): Promise<IteratorResult<string>> => {
      this.planStarted.resolve();
      return new Promise<IteratorResult<string>>((_resolve, reject) => {
        request.signal?.addEventListener("abort", () => {
          this.planAborted.resolve();
          reject(new Error("aborted"));
        });
      });
    };
    return { [Symbol.asyncIterator]: () => ({ next }) };
  }

  async generateStructured<T>(request: StructuredRequest<T>): Promise<T> {
    if (request.schemaName === "moderation_verdict") {
      return request.schema.parse({ allowed: true, reason: "Fine for class." });
    }
    return request.schema.parse(OPENER);
  }
}

let closeApp: (() => Promise<void>) | undefined;

afterEach(async () => {
  await closeApp?.();
  closeApp = undefined;
});

describe("client disconnect", () => {
  it("aborts the in-flight model call when the student leaves", async () => {
    const llm = new HangingPlannerProvider();
    const app = await startApp({
      llm,
      store: new LessonStore(60_000),
      log: { warn: () => undefined, info: () => undefined },
      visualConcurrency: 2,
      visualMaxTokens: { svg: 3500, canvas: 5000, three: 6000 },
      visualFormat: "html",
      sceneMaxTokens: 1200,
      plannerLineMaxBytes: 8_000,
      step0HedgeMs: 60_000,
      eventsLegacy: false,
    });
    closeApp = () => app.close();
    await app.listen({ port: 0, host: "127.0.0.1" });
    const { port } = app.server.address() as AddressInfo;

    const controller = new AbortController();
    const request = fetch(`http://127.0.0.1:${port}/v1/lessons`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic: "Photosynthesis" }),
      signal: controller.signal,
    });
    const settled = request.catch(() => undefined);

    await llm.planStarted.promise;
    controller.abort();
    await settled;

    await expect(
      Promise.race([
        llm.planAborted.promise.then(() => "aborted"),
        new Promise((resolve) => setTimeout(() => resolve("timed out"), 2000)),
      ]),
    ).resolves.toBe("aborted");
  });
});
