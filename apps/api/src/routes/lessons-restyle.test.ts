import { ANSWER_VISUAL_INDEX, STYLE_CATALOG } from "@aipilot/protocol";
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
  hold(deps, plan.plan.lessonId);
  return { lessonId: plan.plan.lessonId, app: instance };
}

const restyle = (instance: FastifyInstance, id: string, index: number, payload: unknown) =>
  instance.inject({
    method: "POST",
    url: `/v1/lessons/${id}/steps/${index}/restyle`,
    payload: payload as object,
  });

const NIL_ID = "00000000-0000-0000-0000-000000000000";
const VISUAL_ID = "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21";
const UNHELD_ID = "1b2c3d4e-5f60-4712-8839-0a1b2c3d4e5f";
const VALID = { visualId: VISUAL_ID, style: "doodle", origin: "plan" };

/**
 * Puts the picture being restyled into the store (task 1.12).
 *
 * The route now refuses an id the lesson does not hold, and a restyle reads the stored item for
 * the technique the picture was drawn in. `hand_drawn_sketch` so the "chosen style wins"
 * assertions below cannot pass by accident.
 */
function hold(deps: Deps, lessonId: string): void {
  deps.store.saveItem(lessonId, {
    visualId: VISUAL_ID,
    stepIndex: 0,
    origin: "plan",
    lang: "en",
    style: "hand_drawn_sketch",
    body: { format: "html", kind: "svg", html: GOOD_SVG },
  });
}

describe("POST /v1/lessons/:id/steps/:index/restyle errors", () => {
  it("returns a 404 problem for an unknown lesson", async () => {
    app = await startApp();
    const res = await restyle(app, NIL_ID, 0, VALID);
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects a non-uuid lesson id", async () => {
    app = await startApp();
    const res = await restyle(app, "not-a-uuid", 0, VALID);
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "/id" })]),
    );
  });

  it.each([
    ["a missing style", { visualId: VISUAL_ID, origin: "plan" }, 0],
    ["a style that is not in the catalog", { ...VALID, style: "crayon" }, 0],
    // "auto" is a LESSON-level choice: it means "let the planner pick". A restyle is the
    // student naming one, so the route takes an id and nothing else.
    ["auto, which is a choice and not a style", { ...VALID, style: "auto" }, 0],
    ["a missing visualId", { style: "doodle", origin: "plan" }, 0],
    ["a malformed visualId", { ...VALID, visualId: "not-a-uuid" }, 0],
    ["an origin with no producer", { ...VALID, origin: "sketch" }, 0],
    // A restyle has nothing to say about a crash, so the repair field is not accepted here.
    ["negative index", VALID, -1],
    ["index above maximum", VALID, 21],
  ])("rejects %s", async (_name, payload, index) => {
    const started = await startLesson(makeDeps());
    const res = await restyle(started.app, started.lessonId, index, payload);
    expect(res.statusCode).toBe(400);
  });

  /** The same tightening as the repair route's, and for the same reason. */
  it("returns a 404 for a picture this lesson does not hold, before any model call", async () => {
    const deps = makeDeps();
    const started = await startLesson(deps);
    deps.llm.calls.length = 0;
    const res = await restyle(started.app, started.lessonId, 0, {
      ...VALID,
      visualId: UNHELD_ID,
    });
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(deps.llm.calls).toEqual([]);
  });

  it("returns a 503 problem when the provider is unavailable", async () => {
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store: new LessonStore(60_000),
    });
    const res = await restyle(app, NIL_ID, 0, VALID);
    expect(res.statusCode).toBe(503);
  });
});

describe("POST /v1/lessons/:id/steps/:index/restyle stream", () => {
  /**
   * The two things that make a restyle not a repair, asserted together because getting either
   * wrong breaks the board: the new picture carries the CHOSEN style, and it carries a FRESH
   * id. Reusing the request's id would mark the slot repaired and spend the one automatic
   * redraw the picture gets on a change the student asked for.
   */
  it("draws the step again in the chosen style under a new id", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await restyle(instance, lessonId, 0, VALID);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("text/event-stream; charset=utf-8");

    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    const item = events[0]?.type === "board_item" ? events[0].item : null;
    expect(item).toMatchObject({ stepIndex: 0, origin: "plan", style: "doodle" });
    expect(item?.visualId).not.toBe(VISUAL_ID);
  });

  /** The new look has to reach the model, or the picture comes back in the old one. */
  it("puts the chosen style's art direction in the prompt", async () => {
    const deps = makeDeps();
    const { app: instance, lessonId } = await startLesson(deps);
    deps.llm.calls.length = 0;
    await restyle(instance, lessonId, 0, VALID);

    const prompt = deps.llm.calls.map((call) => call.prompt).join("\n");
    expect(prompt).toContain(STYLE_CATALOG.doodle.direction);
    expect(prompt).toContain(STYLE_CATALOG.doodle.label.en);
  });

  /**
   * §2.2b's regression. A restyled ANSWER picture must come back with `origin: "talk"`, because
   * that is the only route to the `answer.visual` slot the old picture occupies. An origin of
   * its own would land it on the hidden step picture instead and blank the answer.
   */
  it("echoes the source origin so a restyled answer lands in the answer's slot", async () => {
    const deps = makeDeps({
      teacher_answer: () => ({
        narration: "Let me draw it.",
        caption: "A quick sketch",
        newVisual: { brief: "A blue sky diagram", kind: "svg" },
      }),
    });
    const { app: instance, lessonId } = await startLesson(deps);
    await instance.inject({
      method: "POST",
      url: `/v1/lessons/${lessonId}/questions`,
      payload: { question: "Why is it blue?", currentStepIndex: 0 },
    });

    const res = await restyle(instance, lessonId, ANSWER_VISUAL_INDEX, {
      ...VALID,
      origin: "talk",
    });
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    expect(events[0]).toMatchObject({ item: { origin: "talk", style: "doodle" } });
  });

  it("fails for an answer picture with no history", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await restyle(instance, lessonId, ANSWER_VISUAL_INDEX, {
      ...VALID,
      origin: "talk",
    });
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["board_item_failed", "done"]);
  });

  /**
   * A failed restyle reports against the NEW id, never the old one. The client keeps the old
   * picture on screen for the whole restyle, so a failure filed against the id on screen would
   * destroy a picture that is still working.
   */
  it("fails against the new id, leaving the picture on screen untouched", async () => {
    const deps = makeDeps({}, () => {
      throw new Error("Generation failed");
    });
    const { app: instance, lessonId } = await startLesson(deps);
    const res = await restyle(instance, lessonId, 0, VALID);
    expect(res.statusCode).toBe(200);

    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["board_item_failed", "done"]);
    const failure = events[0];
    if (failure?.type !== "board_item_failed") throw new Error("expected a failure event");
    expect(failure.visualId).not.toBe(VISUAL_ID);
    expect(failure).toMatchObject({ stepIndex: 0, origin: "plan" });
  });
});
