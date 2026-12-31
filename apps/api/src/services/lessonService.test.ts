import { describe, expect, it } from "vitest";
import { ProviderUnavailableError } from "../providers/llm/errors";
import { GOOD_SVG, collect, makeDeps, noAbort } from "../test/fixtures";
import { createLessonEvents } from "./lessonService";
import { createLimiter } from "./visualEvents";

const request = { topic: "Photosynthesis", level: "primary" as const };

describe("createLessonEvents", () => {
  it("streams plan_started, plan, one visual per step, then done", async () => {
    const deps = makeDeps();
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events[0]?.type).toBe("plan_started");
    expect(events[1]?.type).toBe("plan");
    expect(events.at(-1)?.type).toBe("done");
    const visuals = events.filter((event) => event.type === "step_visual");
    expect(visuals).toHaveLength(3);
    if (events[1]?.type === "plan") {
      expect(events[1].plan.steps.map((s) => s.index)).toEqual([0, 1, 2]);
      expect(events[1].plan.topic).toBe("Photosynthesis");
      expect(deps.store.get(events[1].plan.lessonId).level).toBe("primary");
    }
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

  it("degrades one failing visual to step_visual_failed and keeps going", async () => {
    const deps = makeDeps({}, (req) =>
      req.prompt.includes("Draw thing 2") ? "<script>fetch('/x')</script>" : GOOD_SVG,
    );
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type === "step_visual_failed")).toHaveLength(1);
    expect(events.filter((event) => event.type === "step_visual")).toHaveLength(2);
    expect(events.at(-1)?.type).toBe("done");
    expect(deps.warnings).toContain("step visual failed");
  });

  it("repairs a visual once when lint fails the first attempt", async () => {
    let calls = 0;
    const deps = makeDeps({}, () => (++calls === 1 ? "<iframe></iframe>" : GOOD_SVG));
    const events = await collect(createLessonEvents(deps, request, noAbort()));
    expect(events.filter((event) => event.type === "step_visual")).toHaveLength(3);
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
