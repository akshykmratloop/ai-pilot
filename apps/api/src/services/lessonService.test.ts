import { describe, expect, it } from "vitest";
import { ProviderUnavailableError } from "../providers/llm/errors";
import { GOOD_SVG, collect, makeDeps, makeScriptedDeps, noAbort } from "../test/fixtures";
import { STREAM_KEYS, gate } from "../test/scriptedProvider";
import { createLessonEvents } from "./lessonService";
import { createLimiter } from "./visualEvents";

const request = {
  topic: "Photosynthesis",
  level: "primary" as const,
  lang: "en" as const,
  style: "auto" as const,
};

describe("createLessonEvents", () => {
  it("streams plan_started, the steps, the plan, a visual each, then done", async () => {
    const deps = makeDeps();
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events[0]?.type).toBe("plan_started");
    // `plan` is found, not indexed: `plan_step` events now precede it, which is the point.
    const plan = events.find((event) => event.type === "plan");
    expect(plan).toBeDefined();
    expect(events.at(-1)?.type).toBe("done");
    const visuals = events.filter((event) => event.type === "board_item");
    expect(visuals).toHaveLength(3);
    if (plan?.type === "plan") {
      expect(plan.plan.steps.map((s) => s.index)).toEqual([0, 1, 2]);
      expect(plan.plan.topic).toBe("Photosynthesis");
      expect(deps.store.get(plan.plan.lessonId).level).toBe("primary");
    }
  });

  /** The reason this commit exists: step 0 reaches the student before the plan does. */
  it("emits step 0 before the plan, and its picture before any other step's", async () => {
    const deps = makeDeps();
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    const types = events.map((event) => event.type);

    const firstStep = types.indexOf("plan_step");
    const planAt = types.indexOf("plan");
    expect(firstStep).toBeGreaterThanOrEqual(0);
    expect(firstStep).toBeLessThan(planAt);

    const step0 = events.find((event) => event.type === "plan_step");
    if (step0?.type === "plan_step") expect(step0.step.index).toBe(0);

    const firstVisual = events.find((event) => event.type === "board_item");
    if (firstVisual?.type === "board_item") expect(firstVisual.item.stepIndex).toBe(0);
  });

  /**
   * The actual deliverable. The planner is the slow call, so if step 0's picture were simply
   * awaited after the plan it would sit finished and unsent for as long as planning took.
   */
  it("sends step 0's picture before the plan when the planner is slower", async () => {
    const slowPlanner = gate();
    const deps = makeScriptedDeps({ [STREAM_KEYS.planner]: [{ until: slowPlanner.promise }] });

    const events: string[] = [];
    const iterator = createLessonEvents(deps, request, noAbort());
    // plan_started, then step 0's text, then step 0's picture — all before the plan exists.
    for (let i = 0; i < 3; i += 1) {
      const next = await iterator.next();
      if (next.done === true) break;
      events.push(next.value.type);
    }
    slowPlanner.open();
    await collect(iterator);

    expect(events).toEqual(["plan_started", "plan_step", "board_item"]);
  });

  it("asks the opener tier for step 0 and the planner tier for the rest", async () => {
    const deps = makeDeps();
    await collect(createLessonEvents(deps, request, noAbort()));
    const tiers = deps.llm.calls.map((call) => call.tier);
    expect(tiers.filter((tier) => tier === "opener")).toHaveLength(1);
    expect(tiers.filter((tier) => tier === "planner")).toHaveLength(1);
  });

  // The board has nothing to draw until the plan lands, so the id and the topic go out
  // ahead of every model call and the client writes the title in chalk immediately.
  it("announces the lesson before calling any model, and keeps the id for the plan", async () => {
    const deps = makeDeps();
    const iterator = createLessonEvents(deps, request, noAbort());
    const first = (await iterator.next()).value;
    expect(first).toMatchObject({
      type: "plan_started",
      topic: "Photosynthesis",
      level: "primary",
      lang: "en",
    });
    expect(deps.llm.calls).toHaveLength(0);

    const rest = await collect(iterator);
    const plan = rest.find((event) => event.type === "plan");
    expect(first?.type === "plan_started" && plan?.type === "plan").toBe(true);
    if (first?.type === "plan_started" && plan?.type === "plan") {
      expect(plan.plan.lessonId).toBe(first.lessonId);
    }
  });

  it("uses the planner tier for the plan and the visual tier for pictures", async () => {
    const deps = makeDeps();
    await collect(createLessonEvents(deps, request, noAbort()));
    const tiers = deps.llm.calls.map((call) => call.tier);
    expect(tiers.filter((tier) => tier === "planner")).toHaveLength(1);
    expect(tiers.filter((tier) => tier === "visual")).toHaveLength(3);
  });

  it("blocks a disallowed topic without emitting a plan", async () => {
    const deps = makeDeps({
      moderation_verdict: () => ({ allowed: false, reason: "Let us pick something else." }),
    });
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type !== "plan_started")).toEqual([
      { type: "error", code: "topic_not_allowed", message: "Let us pick something else." },
    ]);
    expect(deps.store.size).toBe(0);
  });

  it("degrades one failing visual to board_item_failed and keeps going", async () => {
    const deps = makeDeps({}, (req) =>
      req.prompt.includes("Draw thing 2") ? "<script>fetch('/x')</script>" : GOOD_SVG,
    );
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type === "board_item_failed")).toHaveLength(1);
    expect(events.filter((event) => event.type === "board_item")).toHaveLength(2);
    expect(events.at(-1)?.type).toBe("done");
    expect(deps.warnings).toContain("step visual failed");
  });

  it("repairs a visual once when lint fails the first attempt", async () => {
    let calls = 0;
    const deps = makeDeps({}, () => (++calls === 1 ? "<iframe></iframe>" : GOOD_SVG));
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type === "board_item")).toHaveLength(3);
    expect(deps.llm.calls.filter((call) => call.tier === "visual")).toHaveLength(4);
  });

  it("maps a missing provider credential to provider_unavailable", async () => {
    const deps = makeDeps({
      moderation_verdict: () => {
        throw new ProviderUnavailableError("anthropic", "no key");
      },
    });
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type !== "plan_started")).toMatchObject([
      { type: "error", code: "provider_unavailable" },
    ]);
  });

  it("stops quietly when the client disconnects", async () => {
    const controller = new AbortController();
    const deps = makeDeps();
    const iterator = createLessonEvents(deps, request, controller.signal);
    await iterator.next();
    controller.abort();
    const rest = await collect(iterator);
    expect(rest.every((event) => event.type !== "error")).toBe(true);
  });
});

describe("createLimiter", () => {
  it("never runs more than the limit at once", async () => {
    const limit = createLimiter(2);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    };
    await Promise.all(Array.from({ length: 6 }, () => limit(task)));
    expect(peak).toBe(2);
  });
});
