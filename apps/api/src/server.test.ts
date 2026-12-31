import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { makeDeps } from "./test/fixtures";
import { WEB_ORIGIN, isProblem, startApp } from "./test/http";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const createLesson = (instance: FastifyInstance, origin?: string) =>
  instance.inject({
    method: "POST",
    url: "/v1/lessons",
    headers: origin ? { origin } : {},
    payload: { topic: "Photosynthesis" },
  });

describe("CORS", () => {
  it("allows only the configured web origin", async () => {
    app = await startApp();
    const allowed = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: WEB_ORIGIN },
    });
    const denied = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "http://evil.example" },
    });
    expect(allowed.headers["access-control-allow-origin"]).toBe(WEB_ORIGIN);
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers a preflight for the lesson endpoint", async () => {
    app = await startApp();
    const res = await app.inject({
      method: "OPTIONS",
      url: "/v1/lessons",
      headers: {
        origin: WEB_ORIGIN,
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(WEB_ORIGIN);
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });

  it("keeps CORS and security headers on the streamed response", async () => {
    app = await startApp();
    const res = await createLesson(app, WEB_ORIGIN);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    expect(res.headers["access-control-allow-origin"]).toBe(WEB_ORIGIN);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
  });
});

describe("error responses", () => {
  it("returns a problem for an unknown route", async () => {
    app = await startApp();
    const res = await app.inject({ method: "GET", url: "/nope" });
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("rejects a body over the configured limit with 413", async () => {
    app = await startApp(makeDeps(), { MAX_BODY_BYTES: "1024" });
    const res = await app.inject({
      method: "POST",
      url: "/v1/lessons",
      payload: { topic: "x".repeat(2000) },
    });
    expect(res.statusCode).toBe(413);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("hides the details of an unexpected failure", async () => {
    const deps = makeDeps();
    app = await startApp(deps);
    app.get("/boom", () => {
      throw new Error("secret internal detail");
    });
    const res = await app.inject({ method: "GET", url: "/boom" });
    expect(res.statusCode).toBe(500);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(res.body).not.toContain("secret internal detail");
    expect(deps.warnings).toContain("unhandled request error");
  });
});

const QUESTION_URL = "/v1/lessons/00000000-0000-0000-0000-000000000000/questions";
const QUESTION_PAYLOAD = { question: "Why?", currentStepIndex: 0 };
const askQuestion = (instance: FastifyInstance) =>
  instance.inject({ method: "POST", url: QUESTION_URL, payload: QUESTION_PAYLOAD });

describe("rate limiting", () => {
  it("returns a 429 problem with Retry-After once the limit is spent", async () => {
    app = await startApp(makeDeps(), { LESSON_RATE_LIMIT_PER_MIN: "2" });
    expect((await createLesson(app)).statusCode).toBe(200);
    expect((await createLesson(app)).statusCode).toBe(200);
    const limited = await createLesson(app);
    expect(limited.statusCode).toBe(429);
    expect(isProblem(limited.headers["content-type"])).toBe(true);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("applies the limit to the question route too", async () => {
    app = await startApp(makeDeps(), { QUESTION_RATE_LIMIT_PER_MIN: "1" });
    expect((await askQuestion(app)).statusCode).toBe(404);
    expect((await askQuestion(app)).statusCode).toBe(429);
  });

  // A lesson is ~20 model calls and a question is one, so they cannot share a budget:
  // asking a few questions must never cost the student their next class.
  it("gives each route its own budget", async () => {
    app = await startApp(makeDeps(), {
      LESSON_RATE_LIMIT_PER_MIN: "1",
      QUESTION_RATE_LIMIT_PER_MIN: "2",
    });
    expect((await createLesson(app)).statusCode).toBe(200);
    expect((await createLesson(app)).statusCode).toBe(429);
    expect((await askQuestion(app)).statusCode).toBe(404);
    expect((await askQuestion(app)).statusCode).toBe(404);
    expect((await askQuestion(app)).statusCode).toBe(429);
  });
});
