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

const ask = (instance: FastifyInstance, id: string, payload: unknown) =>
  instance.inject({
    method: "POST",
    url: `/v1/lessons/${id}/questions`,
    payload: payload as object,
  });

const NIL_ID = "00000000-0000-0000-0000-000000000000";
const VALID = { question: "Why is the sky blue?", currentStepIndex: 1 };

describe("POST /v1/lessons/:id/questions errors", () => {
  it("returns a 404 problem for an unknown lesson", async () => {
    app = await startApp();
    const res = await ask(app, NIL_ID, VALID);
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects a non-uuid lesson id", async () => {
    app = await startApp();
    const res = await ask(app, "not-a-uuid", VALID);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "/id" })]),
    );
  });

  it.each([
    ["empty question", { question: "", currentStepIndex: 0 }, "/question"],
    ["question too long", { question: "q".repeat(1001), currentStepIndex: 0 }, "/question"],
    ["negative step", { question: "Why?", currentStepIndex: -1 }, "/currentStepIndex"],
    ["step above the maximum", { question: "Why?", currentStepIndex: 21 }, "/currentStepIndex"],
  ])("rejects %s", async (_name, payload, path) => {
    const started = await startLesson(makeDeps());
    const res = await ask(started.app, started.lessonId, payload);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toEqual(expect.arrayContaining([expect.objectContaining({ path })]));
  });

  it("returns a 503 problem when the provider is unavailable", async () => {
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store: new LessonStore(60_000),
    });
    const res = await ask(app, NIL_ID, VALID);
    expect(res.statusCode).toBe(503);
  });
});

describe("POST /v1/lessons/:id/questions stream", () => {
  it("answers in character and finishes", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await ask(instance, lessonId, VALID);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("text/event-stream; charset=utf-8");
    expect(parseSse(res.body)).toEqual([
      {
        type: "answer",
        narration: "Good question!",
        caption: "Nice",
        insertAfterStep: null,
        hasVisual: false,
      },
      { type: "done" },
    ]);
  });

  it("adds a picture after the current step when the teacher draws one", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A blue sky diagram", kind: "svg" },
      }),
    });
    const { app: instance, lessonId } = await startLesson(deps);
    const events = parseSse((await ask(instance, lessonId, VALID)).body);
    expect(events.map((event) => event.type)).toEqual(["answer", "board_item", "done"]);
    expect(events[0]).toMatchObject({ insertAfterStep: 1, hasVisual: true });
    expect(events[1]).toMatchObject({
      item: { stepIndex: ANSWER_VISUAL_INDEX, origin: "talk" },
    });
  });

  it("declines a question the moderator refuses and does not record it", async () => {
    const deps = makeDeps({
      moderation_verdict: (req) => ({ allowed: !req.prompt.includes("forbidden"), reason: "No." }),
    });
    const { app: instance, lessonId } = await startLesson(deps);
    const res = await ask(instance, lessonId, {
      question: "Tell me something forbidden",
      currentStepIndex: 0,
    });
    const events = parseSse(res.body);
    expect(events).toMatchObject([
      { type: "answer", hasVisual: false, insertAfterStep: null },
      { type: "done" },
    ]);
    expect(events[0]).not.toMatchObject({ narration: "Good question!" });
    expect(deps.store.get(lessonId).history).toHaveLength(0);
  });
});
