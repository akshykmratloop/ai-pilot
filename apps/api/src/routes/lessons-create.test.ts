import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { LessonStore } from "../services/lessonStore";
import { GOOD_SVG, makeDeps, structuredByName } from "../test/fixtures";
import { isProblem, parseSse, startApp } from "../test/http";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const create = (instance: FastifyInstance, payload?: unknown) =>
  instance.inject({ method: "POST", url: "/v1/lessons", payload: payload as object });

describe("POST /v1/lessons validation", () => {
  it.each([
    ["topic too short", { topic: "a", level: "primary" }, "/topic"],
    ["topic too long", { topic: "x".repeat(201), level: "primary" }, "/topic"],
    // Markup-shaped text is a valid topic now (it is just text); what must still fail is
    // a topic with nothing visible left once invisibles and whitespace are removed.
    ["topic with nothing visible in it", { topic: " \u200B\uFEFF ", level: "primary" }, "/topic"],
    ["unknown level", { topic: "Gravity", level: "phd" }, "/level"],
    ["topic not a string", { topic: 42, level: "primary" }, "/topic"],
  ])("rejects %s with a field-level problem", async (_name, payload, path) => {
    app = await startApp();
    const res = await create(app, payload);
    expect(res.statusCode).toBe(400);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(res.json().errors).toEqual(expect.arrayContaining([expect.objectContaining({ path })]));
  });

  it("rejects a missing body", async () => {
    app = await startApp();
    const res = await create(app);
    expect(res.statusCode).toBe(400);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects malformed JSON", async () => {
    app = await startApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/lessons",
      headers: { "content-type": "application/json" },
      payload: "{not json",
    });
    expect(res.statusCode).toBe(400);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("returns a 503 problem when the provider is unavailable", async () => {
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store: new LessonStore(60_000),
    });
    const res = await create(app, { topic: "Photosynthesis" });
    expect(res.statusCode).toBe(503);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });
});

describe("POST /v1/lessons stream", () => {
  it("streams plan_started, plan, one visual per step, then done", async () => {
    app = await startApp();
    const res = await create(app, { topic: "Photosynthesis", level: "primary" });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("text/event-stream; charset=utf-8");
    expect(res.headers["cache-control"]).toBe("no-cache, no-transform");

    const events = parseSse(res.body);
    const types = events.map((event) => event.type);
    expect(types[0]).toBe("plan_started");
    // `plan` is preceded by one `plan_step` per step now, so it is found rather than indexed.
    expect(types.indexOf("plan_step")).toBeLessThan(types.indexOf("plan"));
    expect(types.at(-1)).toBe("done");
    expect(types.filter((type) => type === "step_visual")).toHaveLength(3);
    expect(events[0]).toMatchObject({ type: "plan_started", topic: "Photosynthesis" });
    expect(events.find((event) => event.type === "plan")).toMatchObject({
      type: "plan",
      plan: { topic: "Photosynthesis" },
    });
  });

  it("sends the moderation refusal as a stream error and nothing else", async () => {
    app = await startApp(
      makeDeps({ moderation_verdict: () => ({ allowed: false, reason: "Not for class." }) }),
    );
    const res = await create(app, { topic: "Something unsuitable" });
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body).filter((event) => event.type !== "plan_started");
    expect(events).toEqual([
      { type: "error", code: "topic_not_allowed", message: "Not for class." },
    ]);
  });

  it("reports a mid-stream failure as an error event with no raw details", async () => {
    // The OPENER, because the planner no longer ends a lesson: step 0 is the one call this
    // class cannot be taught without, so its failure is what reaches the student as an error.
    const deps = makeDeps({
      lesson_opener: () => {
        throw new Error("secret internal detail");
      },
    });
    app = await startApp(deps);
    const res = await create(app, { topic: "Photosynthesis" });
    const events = parseSse(res.body).filter((event) => event.type !== "plan_started");
    expect(events.map((event) => event.type)).toEqual(["error"]);
    expect(events.at(-1)).toMatchObject({ type: "error", code: "internal_error" });
    expect(res.body).not.toContain("secret internal detail");
    expect(deps.warnings).toContain("lesson generation failed");
  });

  /** G5/K1: a dead planner is a shorter class, not a dead lesson. */
  it("finishes the class with a reduced plan when the planner stream dies", async () => {
    const deps = makeDeps({}, undefined, undefined, () => {
      throw new Error("planner down");
    });
    app = await startApp(deps);
    const res = await create(app, { topic: "Photosynthesis" });

    const events = parseSse(res.body);
    expect(events.map((event) => event.type).at(-1)).toBe("done");
    const plan = events.find((event) => event.type === "plan");
    expect(plan).toMatchObject({ plan: { reduced: true } });
    expect(deps.warnings).toContain("planner stream failed");
  });

  // The topic keeps its brackets through validation; what this proves is that they are
  // neutralised at the prompt boundary, which is where markup could actually do harm.
  it("neutralizes markup in the topic before it reaches the model", async () => {
    const deps = makeDeps();
    app = await startApp(deps);
    await create(app, { topic: "Photosynthesis <script>alert('xss')</script>" });
    // Found by tier: the planner is a streamed call now and carries no schema name.
    const planCall = deps.llm.calls.find((call) => call.tier === "planner");
    expect(planCall?.prompt).toContain("Photosynthesis");
    expect(planCall?.prompt).not.toContain("<script>");
    expect(planCall?.prompt).toContain("(script)alert('xss')(/script)");
  });
});
