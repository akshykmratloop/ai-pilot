import type { LessonEvent } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import type { TextRequest, TextStream } from "../providers/llm/base";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import { GOOD_SVG, collect, makeDeps, noAbort, structuredByName } from "../test/fixtures";
import { gate } from "../test/scriptedProvider";
import { createLessonEvents } from "./lessonService";

const request = {
  topic: "Photosynthesis",
  level: "primary" as const,
  lang: "en" as const,
  style: "auto" as const,
};

const HEADER = JSON.stringify({ title: "A class", summary: "A summary." });

const planLine = (index: number) =>
  JSON.stringify({
    index,
    title: `Step ${index}`,
    narration: `Narration for step ${index}.`,
    caption: `Caption ${index}`,
    visualBrief: `Draw thing ${index}`,
    visualKind: "svg",
    style: "flat_vector",
    labels: [],
  });

interface PacedLine {
  text: string;
  /** Held until this settles, so a test decides WHEN the line closes. */
  after?: Promise<unknown>;
}

/** A real vendor stops on abort, and a double that does not would hang the abort test. */
const rejectOnAbort = (signal?: AbortSignal): Promise<never> =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });

/** A promise that is already failed, with its rejection handled so vitest stays quiet. */
function dying(): Promise<never> {
  const failed = Promise.reject(new Error("upstream died"));
  failed.catch(() => undefined);
  return failed;
}

/**
 * A planner whose lines close when the test says so. The scripted provider can hold a stream
 * before its first delta but not between deltas, and "a step arrives while an earlier
 * step's picture is already finished" is exactly a between-deltas condition.
 */
class PacedPlanner extends FakeLlmProvider {
  constructor(private readonly lines: readonly PacedLine[]) {
    super(structuredByName(), () => GOOD_SVG);
  }

  override async *stream(request: TextRequest): TextStream {
    if (request.tier !== "planner") {
      yield* super.stream(request);
      return;
    }
    this.calls.push(request);
    for (const line of this.lines) {
      if (line.after !== undefined) await Promise.race([line.after, rejectOnAbort(request.signal)]);
      yield `${line.text}\n`;
    }
  }
}

function pacedDeps(lines: readonly PacedLine[]) {
  const base = makeDeps();
  return { ...base, llm: new PacedPlanner(lines) };
}

const indexOfStep = (events: readonly LessonEvent[], index: number): number =>
  events.findIndex((event) => event.type === "plan_step" && event.step.index === index);

const indexOfVisual = (events: readonly LessonEvent[], index: number): number =>
  events.findIndex((event) => event.type === "board_item" && event.item.stepIndex === index);

describe("createLessonEvents with a streaming planner", () => {
  /**
   * The deliverable, stated as an ordering: step 2's text arrives AFTER step 1's picture is
   * already on the board. With a whole-plan planner that was impossible — every step was
   * known before any picture started, and the pictures came in a second wave.
   */
  it("keeps teaching while later steps are still being written", async () => {
    const release = gate();
    const deps = pacedDeps([
      { text: HEADER },
      { text: planLine(1) },
      { text: planLine(2), after: release.promise },
    ]);

    const events: LessonEvent[] = [];
    const iterator = createLessonEvents(deps, request, noAbort());
    for (;;) {
      const next = await iterator.next();
      if (next.done === true) break;
      events.push(next.value);
      if (next.value.type === "board_item" && next.value.item.stepIndex === 1) release.open();
    }

    expect(indexOfVisual(events, 1)).toBeGreaterThan(-1);
    expect(indexOfVisual(events, 1)).toBeLessThan(indexOfStep(events, 2));
    expect(events.at(-1)?.type).toBe("done");
  });

  it("emits the plan only once the last line has closed", async () => {
    const release = gate();
    const deps = pacedDeps([
      { text: HEADER },
      { text: planLine(1) },
      { text: planLine(2), after: release.promise },
    ]);

    const events: LessonEvent[] = [];
    const iterator = createLessonEvents(deps, request, noAbort());
    for (;;) {
      const next = await iterator.next();
      if (next.done === true) break;
      events.push(next.value);
      if (next.value.type === "board_item" && next.value.item.stepIndex === 1) release.open();
    }

    const types = events.map((event) => event.type);
    expect(types.indexOf("plan")).toBeGreaterThan(types.lastIndexOf("plan_step"));
  });

  it("stops quietly when the student leaves while the plan is still arriving", async () => {
    const never = gate();
    const controller = new AbortController();
    const deps = pacedDeps([
      { text: HEADER },
      { text: planLine(1) },
      { text: planLine(2), after: never.promise },
    ]);

    const iterator = createLessonEvents(deps, request, controller.signal);
    for (;;) {
      const next = await iterator.next();
      if (next.done === true) break;
      if (next.value.type === "board_item" && next.value.item.stepIndex === 1) {
        controller.abort();
      }
    }
    // Reaching here at all is the assertion: an unaborted planner line would hang forever.
    expect(controller.signal.aborted).toBe(true);
  });

  /** G5/K1. The planner wrote only noise, so the class is short — and it is still a class. */
  it("falls back to a reduced plan when no line could be used", async () => {
    const deps = makeDeps({}, undefined, undefined, () => "not json\nstill not json");
    const events = await collect(createLessonEvents(deps, request, noAbort()));

    const plan = events.find((event) => event.type === "plan");
    expect(plan?.type === "plan" && plan.plan.reduced).toBe(true);
    expect(events.at(-1)?.type).toBe("done");
    // The reduced plan's own steps are drawn too, so the board is never left empty.
    expect(events.filter((event) => event.type === "board_item").length).toBeGreaterThan(1);
  });

  it("keeps the steps that did arrive when the planner dies mid-plan", async () => {
    const deps = pacedDeps([
      { text: HEADER },
      { text: planLine(1) },
      { text: planLine(2), after: dying() },
    ]);

    const events = await collect(createLessonEvents(deps, request, noAbort()));
    const plan = events.find((event) => event.type === "plan");

    expect(plan?.type === "plan" && plan.plan.steps.map((s) => s.index)).toEqual([0, 1]);
    expect(events.at(-1)?.type).toBe("done");
    expect(deps.warnings).toContain("planner stream failed");
  });
});
