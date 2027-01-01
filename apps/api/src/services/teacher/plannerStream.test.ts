import type { LessonStep, StyleChoice } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import { FakeLlmProvider } from "../../providers/llm/fake/provider";
import { structuredByName, type LogLine } from "../../test/fixtures";
import {
  DIVERGENCE_MESSAGE,
  FALLBACK_MESSAGE,
  MAX_PLANNER_STEPS,
  SKIPPED_LINE_MESSAGE,
  streamPlanSteps,
} from "./plannerStream";

const line = (index: number, title: string) =>
  JSON.stringify({
    index,
    title,
    narration: `Narration for ${title}.`,
    caption: title,
    visualBrief: `Draw ${title}`,
    visualKind: "svg",
    style: "flat_vector",
    labels: [],
  });

const HEADER = JSON.stringify({ title: "A class", summary: "A summary." });

function run(ndjson: string, maxLineBytes = 8_000, style: StyleChoice = "auto") {
  const warnings: LogLine[] = [];
  const llm = new FakeLlmProvider(structuredByName(), () => ndjson);
  const planner = streamPlanSteps({
    llm,
    topic: "Photosynthesis",
    level: "primary",
    style,
    lang: "en",
    log: { warn: (context, message) => void warnings.push({ context, message }) },
    maxLineBytes,
  });
  const collect = async (): Promise<LessonStep[]> => {
    const steps: LessonStep[] = [];
    for await (const step of planner.steps) steps.push(step);
    return steps;
  };
  return { llm, planner, warnings, collect };
}

const messages = (warnings: readonly LogLine[]): string[] => warnings.map((w) => w.message);

describe("streamPlanSteps", () => {
  it("reads the header and renumbers the steps from 1", async () => {
    const { planner, collect } = run([HEADER, line(4, "One"), line(9, "Two")].join("\n"));
    const steps = await collect();

    expect(steps.map((s) => s.title)).toEqual(["One", "Two"]);
    expect(steps.map((s) => s.index)).toEqual([1, 2]);
    expect(planner.result().header).toEqual({ title: "A class", summary: "A summary." });
  });

  /**
   * The ordering subtlety the suppression exists for. Indices are renumbered positionally,
   * so a "drop index 0" check applied AFTER that renumbering would delete the planner's
   * first real step on every single lesson. It must read the index the model reported.
   */
  it("drops the line the model numbered 0, because step 0 belongs to the opener", async () => {
    const { planner, collect, warnings } = run(
      [HEADER, line(0, "My own opening"), line(1, "Real one"), line(2, "Real two")].join("\n"),
    );
    const steps = await collect();

    expect(steps.map((s) => s.title)).toEqual(["Real one", "Real two"]);
    expect(steps.map((s) => s.index)).toEqual([1, 2]);
    expect(planner.result().divergence).toBe(1);
    expect(messages(warnings)).toContain(DIVERGENCE_MESSAGE);
    // A suppression is not a parse failure, and must not be counted as one.
    expect(planner.result().skipped).toBe(0);
  });

  it("skips a line it cannot use and keeps the rest of the class", async () => {
    const { planner, collect, warnings } = run(
      [HEADER, "not json at all", line(1, "One"), JSON.stringify({ index: 2 })].join("\n"),
    );
    const steps = await collect();

    expect(steps.map((s) => s.title)).toEqual(["One"]);
    expect(planner.result().skipped).toBe(2);
    expect(messages(warnings).filter((m) => m === SKIPPED_LINE_MESSAGE)).toHaveLength(2);
  });

  /** The log must name the fields, never the text: a planner line carries teaching prose. */
  it("logs a skipped line by schema path and length, never by content", async () => {
    const secret = "Narration about a very particular child";
    const { collect, warnings } = run([HEADER, JSON.stringify({ narration: secret })].join("\n"));
    await collect();

    const skip = warnings.find((w) => w.message === SKIPPED_LINE_MESSAGE);
    expect(skip?.context.paths).toBeDefined();
    expect(JSON.stringify(skip?.context)).not.toContain("particular child");
  });

  it("reads the last line even though no newline follows it", async () => {
    const { collect } = run([HEADER, line(1, "One"), line(2, "Last")].join("\n"));
    expect((await collect()).map((s) => s.title)).toEqual(["One", "Last"]);
  });

  /**
   * `LessonPlanSchema.steps` is `.max(8)` and the opener owns step 0, so an eighth planner
   * line would make the assembled plan fail to parse after a whole lesson had been paid for.
   */
  it("stops at seven steps however many lines the model writes", async () => {
    const lines = Array.from({ length: 12 }, (_value, i) => line(i + 1, `Step ${i + 1}`));
    const { collect } = run([HEADER, ...lines].join("\n"));

    expect(await collect()).toHaveLength(MAX_PLANNER_STEPS);
  });

  it("treats a line that never ends as one skipped line rather than growing forever", async () => {
    const { planner, collect } = run(`${HEADER}\n{"index":1,${"x".repeat(400)}`, 100);
    await collect();

    expect(planner.result().skipped).toBeGreaterThanOrEqual(1);
  });

  /**
   * The load-bearing property of this file. A generator body does not run until something
   * consumes it, and the consumer only starts after moderation and the opener have returned.
   * If the request were not already on the wire, §3.3's three racing calls would quietly
   * have become three sequential ones.
   */
  it("puts the planner call on the wire before anything consumes the steps", async () => {
    const { llm } = run([HEADER, line(1, "One")].join("\n"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(llm.calls.map((call) => call.tier)).toEqual(["planner"]);
  });
});

describe("streamPlanSteps length retry", () => {
  const tooLong = JSON.stringify({
    index: 1,
    title: "Far too much",
    narration: "x".repeat(2_000),
    caption: "Caption",
    visualBrief: "Draw it",
    visualKind: "svg",
    style: "flat_vector",
    labels: [],
  });

  it("asks once more for a step that was only too long, and uses the answer", async () => {
    const { llm, collect } = run([HEADER, tooLong].join("\n"));
    const steps = await collect();

    expect(steps).toHaveLength(1);
    expect(steps[0]?.index).toBe(1);
    const retried = llm.calls.filter(
      (call) => "schemaName" in call && call.schemaName === "lesson_step_retry",
    );
    expect(retried).toHaveLength(1);
  });

  /** One retry per lesson, not per line: seven blocking calls is the opposite of this task. */
  it("asks only once however many lines are too long", async () => {
    const { llm, planner, collect } = run([HEADER, tooLong, tooLong, tooLong].join("\n"));
    await collect();

    expect(
      llm.calls.filter((call) => "schemaName" in call && call.schemaName === "lesson_step_retry"),
    ).toHaveLength(1);
    expect(planner.result().skipped).toBe(2);
  });
});

/**
 * Style resolution happens HERE, once, as each step is offered — and nowhere downstream. If the
 * visual generator resolved it a second time, a restyle would hand its chosen style in as the
 * step's own and an explicit lesson style would overrule it, so the student would click, wait,
 * pay for a call and get the same picture back.
 */
describe("streamPlanSteps resolves the style at ingest", () => {
  it("keeps the model's per-step pick when the lesson says auto", async () => {
    const ndjson = [HEADER, line(1, "One"), line(2, "Two")].join("\n");
    const steps = await run(ndjson).collect();
    expect(steps.map((step) => step.style)).toEqual(["flat_vector", "flat_vector"]);
  });

  it("lets an explicit lesson style override every step the model picked", async () => {
    const ndjson = [HEADER, line(1, "One"), line(2, "Two")].join("\n");
    const steps = await run(ndjson, 8_000, "whiteboard").collect();
    expect(steps.map((step) => step.style)).toEqual(["whiteboard", "whiteboard"]);
  });

  it("stamps a style even on a line that never named one", async () => {
    const bare = JSON.stringify({
      index: 1,
      title: "One",
      narration: "Narration for One.",
      caption: "One",
      visualBrief: "Draw One",
      visualKind: "svg",
    });
    const steps = await run([HEADER, bare].join("\n"), 8_000, "isometric").collect();
    expect(steps[0]?.style).toBe("isometric");
    expect(steps[0]?.labels).toEqual([]);
  });
});

describe("streamPlanSteps counts what a step's fields cost", () => {
  it("reports a style it could not rescue, without losing the step", async () => {
    const bad = JSON.stringify({
      index: 1,
      title: "One",
      narration: "Narration for One.",
      caption: "One",
      visualBrief: "Draw One",
      visualKind: "svg",
      style: "watercolour_wash",
      labels: [],
    });
    const { planner, collect, warnings } = run([HEADER, bad].join("\n"));
    const steps = await collect();
    expect(steps).toHaveLength(1);
    expect(planner.result().styleFallback).toBe(1);
    expect(planner.result().skipped).toBe(0);
    expect(messages(warnings)).toContain(FALLBACK_MESSAGE);
  });

  it("reports nothing when a near-miss was rescued", async () => {
    const nearMiss = JSON.stringify({
      index: 1,
      title: "One",
      narration: "Narration for One.",
      caption: "One",
      visualBrief: "Draw One",
      visualKind: "svg",
      style: "flat-vector",
      labels: [],
    });
    const { planner, collect } = run([HEADER, nearMiss].join("\n"));
    const steps = await collect();
    expect(steps[0]?.style).toBe("flat_vector");
    expect(planner.result().styleFallback).toBe(0);
    expect(planner.result().labelsFallback).toBe(0);
  });
});
