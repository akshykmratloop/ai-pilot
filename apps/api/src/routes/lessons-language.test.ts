import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { GOOD_SVG, PLAN_HEADER, makeDeps } from "../test/fixtures";
import { isProblem, parseSse, startApp } from "../test/http";

/**
 * `POST /v1/lessons/:id/language` — the mid-class switch (C4), end to end over the real routes.
 *
 * The assertion that matters most here is a NEGATIVE one: the steps the student has already been
 * taught are not re-emitted and not redrawn. A switch that replaced the whole plan would be far
 * easier to write and would throw away the pictures on the board behind the student.
 */

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

type Deps = ReturnType<typeof makeDeps>;

/** The continuation planner's wire format, told apart from a first plan by its system prompt. */
const HINDI_HEADER = { title: "पौधे भोजन कैसे बनाते हैं", summary: "पौधे रोशनी से शर्करा बनाते हैं।" };
const hindiStep = (index: number) => ({
  index,
  title: `चरण ${index}`,
  narration: `चरण ${index} का वर्णन।`,
  caption: `शीर्षक ${index}`,
  visualBrief: `चित्र ${index} बनाओ`,
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
});

/**
 * One responder for both planner calls, branching on the system prompt exactly as the real
 * provider would see them. Returning the English plan for a replan would make every assertion
 * below pass for the wrong reason.
 */
function plannerResponder(): (request: { system: string }) => string {
  return (request) => {
    const replanning = request.system.includes("in a new language");
    const lines = replanning
      ? [HINDI_HEADER, hindiStep(1), hindiStep(2)]
      : [PLAN_HEADER, { ...hindiStep(1), title: "Step 1" }, { ...hindiStep(2), title: "Step 2" }];
    return lines.map((line) => JSON.stringify(line)).join("\n");
  };
}

function deps(): Deps {
  return makeDeps({}, () => GOOD_SVG, 4, plannerResponder());
}

async function startLesson(instance: FastifyInstance): Promise<string> {
  const res = await instance.inject({
    method: "POST",
    url: "/v1/lessons",
    payload: { topic: "Photosynthesis" },
  });
  const plan = parseSse(res.body).find((event) => event.type === "plan");
  if (plan?.type !== "plan") throw new Error("lesson did not produce a plan");
  return plan.plan.lessonId;
}

const switchTo = (instance: FastifyInstance, id: string, payload: unknown) =>
  instance.inject({
    method: "POST",
    url: `/v1/lessons/${id}/language`,
    payload: payload as object,
  });

const NIL_ID = "00000000-0000-0000-0000-000000000000";

describe("POST /v1/lessons/:id/language", () => {
  it("re-plans from the student's step and says where the join is", async () => {
    app = await startApp(deps());
    const id = await startLesson(app);

    const res = await switchTo(app, id, { lang: "hi", fromStepIndex: 1 });
    expect(res.statusCode).toBe(200);
    const events = parseSse(res.body);

    const plan = events.find((event) => event.type === "plan");
    if (plan?.type !== "plan") throw new Error("no replacement plan");
    expect(plan.plan.replacedFrom).toBe(1);
    expect(plan.plan.lang).toBe("hi");
    expect(plan.plan.title).toBe(HINDI_HEADER.title);
    expect(events.at(-1)?.type).toBe("done");
  });

  /**
   * The whole reason `fromStepIndex` exists. Step 0 was taught in English and is still on the
   * board behind the student; re-planning it would rewrite a lesson they have already sat
   * through, and redrawing it would discard a picture they may scroll back to.
   */
  it("keeps the taught steps exactly as they were, and does not redraw them", async () => {
    app = await startApp(deps());
    const id = await startLesson(app);

    const events = parseSse((await switchTo(app, id, { lang: "hi", fromStepIndex: 1 })).body);
    const plan = events.find((event) => event.type === "plan");
    if (plan?.type !== "plan") throw new Error("no replacement plan");

    expect(plan.plan.steps[0]?.title).toBe("Step 0");
    expect(plan.plan.steps[0]?.narration).toBe("Narration for step 0.");
    expect(plan.plan.steps.slice(1).map((step) => step.title)).toEqual(["चरण 1", "चरण 2"]);
    // No `plan_step` and no picture for a step the student has already heard.
    const touched = events.flatMap((event) =>
      event.type === "plan_step"
        ? [event.step.index]
        : event.type === "board_item"
          ? [event.item.stepIndex]
          : [],
    );
    expect(touched).not.toContain(0);
    expect(new Set(touched)).toEqual(new Set([1, 2]));
  });

  /** C3: a picture carries the language it was drawn in, per picture, not per lesson. */
  it("draws the replacement pictures in the new language", async () => {
    app = await startApp(deps());
    const id = await startLesson(app);

    const events = parseSse((await switchTo(app, id, { lang: "hi", fromStepIndex: 1 })).body);
    const items = events.filter((event) => event.type === "board_item");
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      if (item.type !== "board_item") continue;
      expect(item.item.lang).toBe("hi");
    }
  });

  /** The store is the source of truth for every later request, so the switch has to land there. */
  it("answers a later question in the new language", async () => {
    const fake = deps();
    app = await startApp(fake);
    const id = await startLesson(app);
    await switchTo(app, id, { lang: "hi", fromStepIndex: 1 });

    const res = await app.inject({
      method: "POST",
      url: `/v1/lessons/${id}/questions`,
      payload: { question: "यह कैसे होता है?", currentStepIndex: 1 },
    });
    expect(res.statusCode).toBe(200);
    const tutorCall = fake.llm.calls.find(
      (request) => "schemaName" in request && request.schemaName === "teacher_answer",
    );
    // The Hindi LANGUAGE block, which only a lesson whose STORED language is Hindi receives.
    expect(tutorCall?.prompt).toContain("write EVERYTHING in Hindi");
  });

  /**
   * Pressing the chip you are already on. Cheap and silent rather than a re-plan of a class into
   * the language it is already in, which would cost a planner call and change every step title.
   */
  it("does nothing when the lesson is already in that language", async () => {
    const fake = deps();
    app = await startApp(fake);
    const id = await startLesson(app);
    const before = fake.llm.calls.length;

    const events = parseSse((await switchTo(app, id, { lang: "en", fromStepIndex: 1 })).body);
    expect(events).toEqual([{ type: "done" }]);
    expect(fake.llm.calls.length).toBe(before);
  });
});

describe("POST /v1/lessons/:id/language errors", () => {
  it("returns a 404 problem for an unknown lesson", async () => {
    app = await startApp();
    const res = await switchTo(app, NIL_ID, { lang: "hi", fromStepIndex: 0 });
    expect(res.statusCode).toBe(404);
    expect(isProblem(res.headers["content-type"])).toBe(true);
  });

  it("rejects a body that does not name a language", async () => {
    app = await startApp();
    // No default: switching language without saying which one is malformed, not "English".
    expect((await switchTo(app, NIL_ID, { fromStepIndex: 0 })).statusCode).toBe(400);
    expect((await switchTo(app, NIL_ID, { lang: "fr", fromStepIndex: 0 })).statusCode).toBe(400);
    expect((await switchTo(app, NIL_ID, { lang: "hi", fromStepIndex: -1 })).statusCode).toBe(400);
    expect((await switchTo(app, NIL_ID, { lang: "hi" })).statusCode).toBe(400);
  });

  it("returns a 429 problem once the limit is spent", async () => {
    app = await startApp(deps(), { LANGUAGE_RATE_LIMIT_PER_MIN: "1" });
    // The first call is a 404 — a spent limit is about the route, not about succeeding on it.
    expect((await switchTo(app, NIL_ID, { lang: "hi", fromStepIndex: 0 })).statusCode).toBe(404);
    const limited = await switchTo(app, NIL_ID, { lang: "hi", fromStepIndex: 0 });
    expect(limited.statusCode).toBe(429);
    expect(isProblem(limited.headers["content-type"])).toBe(true);
  });
});
