import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { LessonStore } from "../services/lessonStore";
import { GOOD_SVG, makeDeps, structuredByName } from "../test/fixtures";
import { isProblem, startApp } from "../test/http";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const unavailableDeps = () => ({
  ...makeDeps(),
  llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
  store: new LessonStore(60_000),
});

describe("health routes", () => {
  it("GET /health returns ok", async () => {
    app = await startApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("GET /ready returns ok when the provider is available", async () => {
    app = await startApp();
    const res = await app.inject({ method: "GET", url: "/ready" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("GET /ready returns a 503 problem when the provider is unavailable", async () => {
    app = await startApp(unavailableDeps());
    const res = await app.inject({ method: "GET", url: "/ready" });
    expect(res.statusCode).toBe(503);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(res.json()).toMatchObject({ status: 503, title: "Service Unavailable" });
  });

  it("is not rate limited", async () => {
    app = await startApp(makeDeps(), { RATE_LIMIT_PER_MIN: "1" });
    for (let i = 0; i < 4; i += 1) {
      const res = await app.inject({ method: "GET", url: "/health" });
      expect(res.statusCode).toBe(200);
    }
  });
});
