import { LessonEventSchema, LessonPlanSchema, type LessonEvent } from "@aipilot/protocol";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type { SseStream } from "../http/sse";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { lessonSnapshot } from "../services/lessonSnapshot";
import { createLessonEvents } from "../services/lessonService";
import { LessonStore } from "../services/lessonStore";
import {
  GOOD_SVG,
  PLAN_HEADER,
  PLAN_STEPS,
  makeDeps,
  makeScriptedDeps,
  noAbort,
  structuredByName,
} from "../test/fixtures";
import { isProblem, parseSse, startApp } from "../test/http";
import { STREAM_KEYS, gate } from "../test/scriptedProvider";
import { pipeEvents } from "./lessonHelpers";

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

const NIL_ID = "00000000-0000-0000-0000-000000000000";
const REQUEST = { topic: "Photosynthesis", level: "primary", lang: "en", style: "auto" } as const;

/** Collects what reached the student, and lets a test act on each frame as it is sent. */
function recorder(onSend: (event: LessonEvent) => void = () => undefined): {
  stream: SseStream;
  sent: LessonEvent[];
} {
  const sent: LessonEvent[] = [];
  return {
    sent,
    stream: {
      signal: new AbortController().signal,
      send: (event) => {
        sent.push(event);
        onSend(event);
      },
      close: () => undefined,
    },
  };
}

const storedPlan = (lessonId: string) =>
  LessonPlanSchema.parse({
    ...PLAN_HEADER,
    lessonId,
    topic: "Photosynthesis",
    steps: PLAN_STEPS.map((step, index) => ({ ...step, index })),
  });

async function taughtLesson(deps: ReturnType<typeof makeDeps>): Promise<string> {
  app = await startApp(deps);
  const live = await app.inject({ method: "POST", url: "/v1/lessons", payload: REQUEST });
  const plan = parseSse(live.body).find((event) => event.type === "plan");
  if (plan?.type !== "plan") throw new Error("lesson did not produce a plan");
  return plan.plan.lessonId;
}

/**
 * **The regression test this task was nearly shipped without, and it stays first.**
 *
 * `store.save()` runs when the planner closes. Step 0's picture is drawn by the opener and
 * reaches the store seconds earlier, so a store that only accepted items for SAVED lessons would
 * have dropped the first picture a student ever sees — silently, and a resumed class would have
 * shown it as a skeleton for ever. The planner is held open here until that picture is on the
 * wire, so the order the defect needs is produced rather than waited for.
 */
describe("a picture that arrives before the plan", () => {
  it("is on the wire first, and is still in the snapshot afterwards", async () => {
    const planner = gate();
    const deps = makeScriptedDeps({ [STREAM_KEYS.planner]: [{ until: planner.promise }] });
    const { stream, sent } = recorder((event) => {
      if (event.type === "board_item") planner.open();
    });

    await pipeEvents(deps, stream, createLessonEvents(deps, REQUEST, noAbort()), "req-1", "en");

    const types = sent.map((event) => event.type);
    expect(types).toContain("board_item");
    expect(types.indexOf("board_item")).toBeLessThan(types.indexOf("plan"));

    const started = sent[0];
    if (started?.type !== "plan_started") throw new Error("expected plan_started first");
    const replayed = lessonSnapshot(deps.store, started.lessonId).events;
    expect(
      replayed.some((event) => event.type === "board_item" && event.item.stepIndex === 0),
    ).toBe(true);
  });

  /**
   * K8's residual, pinned rather than claimed closed: a reload in the window between the first
   * picture and the plan still buys a new class, because there is no plan to resume to yet.
   */
  it("cannot be resumed until the plan closes, and can be straight afterwards", async () => {
    const planner = gate();
    const deps = makeScriptedDeps({ [STREAM_KEYS.planner]: [{ until: planner.promise }] });
    let lessonId = "";
    let midFlight: "resumes" | "throws" | null = null;
    const { stream } = recorder((event) => {
      if (event.type === "plan_started") lessonId = event.lessonId;
      if (event.type !== "board_item") return;
      // The FIRST picture only. Steps 1..n are drawn after the plan has closed, so recording
      // them too would overwrite the one moment this test is about.
      if (midFlight === null) {
        try {
          lessonSnapshot(deps.store, lessonId);
          midFlight = "resumes";
        } catch {
          midFlight = "throws";
        }
      }
      planner.open();
    });

    await pipeEvents(deps, stream, createLessonEvents(deps, REQUEST, noAbort()), "req-1", "en");

    expect(midFlight).toBe("throws");
    expect(() => lessonSnapshot(deps.store, lessonId)).not.toThrow();
  });
});

describe("GET /v1/lessons/:id", () => {
  it("replays a finished class with its pictures, without calling a model", async () => {
    const deps = makeDeps();
    const lessonId = await taughtLesson(deps);
    const steps = deps.store.get(lessonId).plan.steps.length;
    deps.llm.calls.length = 0;

    const res = await app?.inject({ method: "GET", url: `/v1/lessons/${lessonId}` });
    expect(res?.statusCode).toBe(200);
    const types: string[] = res?.json().events.map((event: LessonEvent) => event.type);
    expect(types[0]).toBe("plan_started");
    expect(types.filter((type) => type === "plan_step")).toHaveLength(steps);
    expect(types.filter((type) => type === "plan")).toHaveLength(1);
    expect(types.filter((type) => type === "board_item")).toHaveLength(steps);
    expect(types.filter((type) => type === "board_item_failed")).toHaveLength(0);
    expect(deps.llm.calls).toEqual([]);
  });

  /**
   * Every replayed frame is a real event. That is the whole reason the route replays events
   * instead of a shape of its own: the client's existing reducer takes them as it takes live
   * ones, so there is no second rehydrate path to drift from the first.
   */
  it("returns frames the event schema accepts", async () => {
    const lessonId = await taughtLesson(makeDeps());
    const res = await app?.inject({ method: "GET", url: `/v1/lessons/${lessonId}` });
    const frames: unknown[] = res?.json().events;
    expect(frames.length).toBeGreaterThan(0);
    for (const frame of frames) expect(() => LessonEventSchema.parse(frame)).not.toThrow();
  });

  it("returns a 404 problem for an unknown lesson", async () => {
    app = await startApp();
    const res = await app.inject({ method: "GET", url: `/v1/lessons/${NIL_ID}` });
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects a non-uuid lesson id", async () => {
    app = await startApp();
    const res = await app.inject({ method: "GET", url: "/v1/lessons/not-a-uuid" });
    expect(res.statusCode).toBe(400);
    expect(res.json().errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "/id" })]),
    );
  });

  it("rate-limits on the lesson bucket", async () => {
    app = await startApp(makeDeps(), { LESSON_RATE_LIMIT_PER_MIN: "1" });
    await app.inject({ method: "GET", url: `/v1/lessons/${NIL_ID}` });
    const res = await app.inject({ method: "GET", url: `/v1/lessons/${NIL_ID}` });
    expect(res.statusCode).toBe(429);
  });

  /**
   * The one lesson route with no 503 guard. A replay makes no model call, so refusing it when
   * the teacher is away would withhold a class that is sitting in memory — and send the student
   * off to buy a new one they cannot have either.
   */
  it("serves a stored class even when the teacher is unavailable", async () => {
    const store = new LessonStore(60_000);
    store.save(storedPlan(NIL_ID), "primary", "en", "auto");
    app = await startApp({
      ...makeDeps(),
      llm: new FakeLlmProvider(structuredByName(), () => GOOD_SVG, false),
      store,
    });

    const res = await app.inject({ method: "GET", url: `/v1/lessons/${NIL_ID}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().events[0]).toMatchObject({ type: "plan_started", lessonId: NIL_ID });
  });
});
