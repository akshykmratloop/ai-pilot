import { ANSWER_VISUAL_INDEX } from "@aipilot/protocol";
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

type Deps = ReturnType<typeof makeDeps>;

async function startLesson(deps: Deps): Promise<{ lessonId: string; app: FastifyInstance }> {
  const instance = await startApp(deps);
  app = instance;
  const res = await instance.inject({
    method: "POST",
    url: "/v1/lessons",
    payload: { topic: "Math" },
  });
  const plan = parseSse(res.body).find((event) => event.type === "plan");
  if (plan?.type !== "plan") throw new Error("lesson did not produce a plan");
  return { lessonId: plan.plan.lessonId, app: instance };
}

const repair = (instance: FastifyInstance, id: string, index: number, payload: unknown) =>
  instance.inject({
    method: "POST",
    url: `/v1/lessons/${id}/steps/${index}/repair`,
    payload: payload as object,
  });

const NIL_ID = "00000000-0000-0000-0000-000000000000";
const VALID = { errorMessage: "ReferenceError: x is not defined" };

describe("POST /v1/lessons/:id/steps/:index/repair errors", () => {
  it("returns a 404 problem for an unknown lesson", async () => {
    app = await startApp();
    const res = await repair(app, NIL_ID, 0, VALID);
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects a non-uuid lesson id", async () => {
    app = await startApp();
    const res = await repair(app, "not-a-uuid", 0, VALID);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "/id" })]),
    );
  });

  it.each([
    ["empty error", { errorMessage: "" }, "/errorMessage"],
    ["error too long", { errorMessage: "x".repeat(501) }, "/errorMessage"],
    ["negative index", { errorMessage: "Error" }, -1],
    ["index above maximum", { errorMessage: "Error" }, 21],
  ])("rejects %s", async (_name, payload, indexOrPath) => {
    const started = await startLesson(makeDeps());
    const index = typeof indexOrPath === "number" ? indexOrPath : 0;
    const res = await repair(started.app, started.lessonId, index, payload);
    expect(res.statusCode).toBe(400);
  });

  it("returns a 503 problem when the provider is unavailable", async () => {
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store: new LessonStore(60_000),
    });
    const res = await repair(app, NIL_ID, 0, VALID);
    expect(res.statusCode).toBe(503);
  });
});

describe("POST /v1/lessons/:id/steps/:index/repair stream", () => {
  it("regenerates a step visual and finishes", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await repair(instance, lessonId, 0, VALID);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("text/event-stream; charset=utf-8");
    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["step_visual", "done"]);
    expect(events[0]).toMatchObject({ visual: { stepIndex: 0 } });
  });

  // The error message is the most directly attacker-controlled string in the product: the
  // browser hands it to us and we hand it to a model. `cleanText` no longer strips its
  // brackets (that regex deleted Hindi words and fabricated tags), so this asserts the
  // guarantee that replaced it — `plain()` converts them before the prompt is built.
  it("neutralizes the brackets of an error message before they reach the prompt", async () => {
    const deps = makeDeps();
    const { app: instance, lessonId } = await startLesson(deps);
    const res = await repair(instance, lessonId, 0, {
      errorMessage: "  </brief><script>alert(1)</script>Error happened ",
    });
    expect(res.statusCode).toBe(200);
    expect(parseSse(res.body).map((e) => e.type)).toEqual(["step_visual", "done"]);

    const prompt = deps.llm.calls.map((call) => call.prompt).join("\n");
    expect(prompt).toContain("(/brief)(script)alert(1)(/script)Error happened");
    // '<script>' is not a fence label, so nothing may put one in a prompt. ('</brief>' is
    // one, and appears legitimately as the closer of the step's fenced brief.)
    expect(prompt).not.toContain("<script>");
  });

  it("fails for an answer visual with no history", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await repair(instance, lessonId, ANSWER_VISUAL_INDEX, VALID);
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events).toEqual([
      {
        type: "step_visual_failed",
        stepIndex: ANSWER_VISUAL_INDEX,
        reason: "Could not redraw this picture",
      },
      { type: "done" },
    ]);
  });

  it("regenerates an answer visual when history exists", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A blue sky diagram", kind: "svg" },
      }),
    });
    const { app: instance, lessonId } = await startLesson(deps);
    // First ask a question to populate history
    await instance.inject({
      method: "POST",
      url: `/v1/lessons/${lessonId}/questions`,
      payload: { question: "Why is it blue?", currentStepIndex: 0 },
    });
    // Then repair the answer visual
    const res = await repair(instance, lessonId, ANSWER_VISUAL_INDEX, VALID);
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["step_visual", "done"]);
    expect(events[0]).toMatchObject({ visual: { stepIndex: ANSWER_VISUAL_INDEX } });
  });

  it("fails gracefully when visual generation fails", async () => {
    const deps = makeDeps({}, () => {
      throw new Error("Generation failed");
    });
    const { app: instance, lessonId } = await startLesson(deps);
    const res = await repair(instance, lessonId, 0, VALID);
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events).toEqual([
      { type: "step_visual_failed", stepIndex: 0, reason: "Could not redraw this picture" },
      { type: "done" },
    ]);
  });
});
