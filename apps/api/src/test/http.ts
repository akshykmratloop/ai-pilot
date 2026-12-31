import { LessonEventSchema, type LessonEvent } from "@aipilot/protocol";
import type { FastifyInstance } from "fastify";
import { loadConfig, type AppConfig } from "../config";
import { buildServer } from "../server";
import type { LessonDeps } from "../services/lessonService";
import { makeDeps } from "./fixtures";

export const WEB_ORIGIN = "http://localhost:3000";

/** Limits are off by default so only the tests that are about limits can trip them. */
export function testConfig(env: Record<string, string> = {}): AppConfig {
  return loadConfig({
    WEB_ORIGIN,
    RATE_LIMIT_PER_MIN: "1000",
    LESSON_RATE_LIMIT_PER_MIN: "1000",
    QUESTION_RATE_LIMIT_PER_MIN: "1000",
    REPAIR_RATE_LIMIT_PER_MIN: "1000",
    ...env,
  });
}

export async function startApp(
  deps: LessonDeps = makeDeps(),
  env: Record<string, string> = {},
): Promise<FastifyInstance> {
  return buildServer(deps, testConfig(env));
}

/** Parses an SSE body through the protocol schema, so any malformed frame fails the test. */
export function parseSse(body: string): LessonEvent[] {
  return body
    .split("\n\n")
    .filter((frame) => frame.trim() !== "")
    .map((frame) => {
      const data = frame.split("\n").find((line) => line.startsWith("data: "));
      if (!data) throw new Error(`SSE frame has no data line: ${frame}`);
      return LessonEventSchema.parse(JSON.parse(data.slice("data: ".length)));
    });
}

export function isProblem(contentType: unknown): boolean {
  return typeof contentType === "string" && contentType.startsWith("application/problem+json");
}
