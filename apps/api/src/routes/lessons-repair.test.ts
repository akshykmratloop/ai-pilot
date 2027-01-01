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
  hold(deps, plan.plan.lessonId, "plan");
  return { lessonId: plan.plan.lessonId, app: instance };
}

const repair = (instance: FastifyInstance, id: string, index: number, payload: unknown) =>
  instance.inject({
    method: "POST",
    url: `/v1/lessons/${id}/steps/${index}/repair`,
    payload: payload as object,
  });

const NIL_ID = "00000000-0000-0000-0000-000000000000";
const VISUAL_ID = "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21";
const UNHELD_ID = "1b2c3d4e-5f60-4712-8839-0a1b2c3d4e5f";
const VALID = {
  errorMessage: "ReferenceError: x is not defined",
  visualId: VISUAL_ID,
  origin: "plan",
};
/** An answer's picture is named by its origin, not by the index it happens to be addressed at. */
const ANSWER_REPAIR = { ...VALID, origin: "talk" };

/**
 * Puts a picture the suite can name into the store (task 1.12).
 *
 * The route now refuses to redraw a `visualId` the lesson does not hold, and the pictures a fake
 * lesson really draws carry random ids. Seeding one under `VISUAL_ID` keeps every assertion in
 * this file about the id being REUSED, which is what a repair is, rather than about plumbing.
 */
function hold(deps: Deps, lessonId: string, origin: "plan" | "talk", stepIndex = 0): void {
  deps.store.saveItem(lessonId, {
    visualId: VISUAL_ID,
    stepIndex,
    origin,
    lang: "en",
    style: "flat_vector",
    body: { format: "html", kind: "svg", html: GOOD_SVG },
  });
}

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
    ["empty error", { ...VALID, errorMessage: "" }, "/errorMessage"],
    ["error too long", { ...VALID, errorMessage: "x".repeat(501) }, "/errorMessage"],
    ["negative index", VALID, -1],
    ["index above maximum", VALID, 21],
    // The two fields D5 added. A repair that cannot name its picture is the state this task
    // exists to end, so an unnamed request is rejected rather than guessed at.
    ["a missing visualId", { errorMessage: "Error", origin: "plan" }, "/visualId"],
    ["a malformed visualId", { ...VALID, visualId: "not-a-uuid" }, "/visualId"],
    // `sketch` is a real origin elsewhere in the catalog but has no producer yet, so the route
    // must refuse it instead of falling through to `plan.steps[index]` and echoing success.
    ["an origin with no producer", { ...VALID, origin: "sketch" }, "/origin"],
  ])("rejects %s", async (_name, payload, indexOrPath) => {
    const started = await startLesson(makeDeps());
    const index = typeof indexOrPath === "number" ? indexOrPath : 0;
    const res = await repair(started.app, started.lessonId, index, payload);
    expect(res.statusCode).toBe(400);
  });

  /**
   * The deliverable `TASKS.md:366` recorded as deferred to 1.12. Until the store kept board
   * items the server trusted whatever id arrived and redrew a real step under it, so a client
   * could name a picture that never existed and be handed one that did — and pay for it.
   */
  it("returns a 404 for a picture this lesson does not hold, before any model call", async () => {
    const deps = makeDeps();
    const started = await startLesson(deps);
    deps.llm.calls.length = 0;
    const res = await repair(started.app, started.lessonId, 0, {
      ...VALID,
      visualId: UNHELD_ID,
    });
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
    expect(res.json().detail).toBe("That picture is no longer on the board.");
    expect(deps.llm.calls).toEqual([]);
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
    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    expect(events[0]).toMatchObject({
      item: { stepIndex: 0, visualId: VISUAL_ID, origin: "plan" },
    });
  });

  // The error message is the most directly attacker-controlled string in the product: the
  // browser hands it to us and we hand it to a model. `cleanText` no longer strips its
  // brackets (that regex deleted Hindi words and fabricated tags), so this asserts the
  // guarantee that replaced it — `plain()` converts them before the prompt is built.
  it("neutralizes the brackets of an error message before they reach the prompt", async () => {
    const deps = makeDeps();
    const { app: instance, lessonId } = await startLesson(deps);
    const res = await repair(instance, lessonId, 0, {
      ...VALID,
      errorMessage: "  </brief><script>alert(1)</script>Error happened ",
    });
    expect(res.statusCode).toBe(200);
    expect(parseSse(res.body).map((e) => e.type)).toEqual(["board_item", "done"]);

    const prompt = deps.llm.calls.map((call) => call.prompt).join("\n");
    expect(prompt).toContain("(/brief)(script)alert(1)(/script)Error happened");
    // '<script>' is not a fence label, so nothing may put one in a prompt. ('</brief>' is
    // one, and appears legitimately as the closer of the step's fenced brief.)
    expect(prompt).not.toContain("<script>");
  });

  it("fails for an answer visual with no history", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const res = await repair(instance, lessonId, ANSWER_VISUAL_INDEX, ANSWER_REPAIR);
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events).toEqual([
      {
        type: "board_item_failed",
        visualId: VISUAL_ID,
        stepIndex: ANSWER_VISUAL_INDEX,
        origin: "talk",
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
    const res = await repair(instance, lessonId, ANSWER_VISUAL_INDEX, ANSWER_REPAIR);
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);
    expect(events.map((e) => e.type)).toEqual(["board_item", "done"]);
    expect(events[0]).toMatchObject({ item: { origin: "talk", visualId: VISUAL_ID } });
  });

  /**
   * The surprise this field exists to prevent. A restyled picture's look lives on the item and
   * never in the stored plan, so a crash after a restyle used to come back in the planner's
   * original style: the student picks one look, the picture breaks, and it returns as another.
   */
  it("keeps a restyled look when the restyled picture is the one that crashed", async () => {
    const { app: instance, lessonId } = await startLesson(makeDeps());
    const planned = await repair(instance, lessonId, 0, VALID);
    const plannedItem = parseSse(planned.body)[0];
    if (plannedItem?.type !== "board_item") throw new Error("expected a board item");
    expect(plannedItem.item.style).not.toBe("doodle");

    const res = await repair(instance, lessonId, 0, { ...VALID, style: "doodle" });
    expect(res.statusCode).toBe(200);
    expect(parseSse(res.body)[0]).toMatchObject({
      // Still the SAME picture — the id is reused, which is what a repair is — but in the look
      // the student chose rather than the one the planner did.
      item: { visualId: VISUAL_ID, stepIndex: 0, style: "doodle" },
    });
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
      {
        type: "board_item_failed",
        visualId: VISUAL_ID,
        stepIndex: 0,
        origin: "plan",
        reason: "Could not redraw this picture",
      },
      { type: "done" },
    ]);
  });
});
