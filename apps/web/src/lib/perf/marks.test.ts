// @vitest-environment node
import { MAX_STEP_INDEX } from "@aipilot/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pairCoverage, pairDeltas, sinceRunStart, snapshot } from "./markQuery";
import {
  LESSON_SCOPE,
  MARK_NAMES,
  MAX_TURN_ID_CHARS,
  beginRun,
  mark,
  resetMarks,
  runOrigin,
  scopeKey,
  stepScope,
  timelineUsable,
  turnScope,
} from "./marks";

/**
 * REAL TIMERS, deliberately. Under `vi.useFakeTimers()` the performance stub accepts every
 * mark and stores none, so this whole suite would pass while measuring nothing. One test
 * below pins that case explicitly.
 */
afterEach(() => {
  vi.useRealTimers();
  resetMarks();
});

describe("scopes", () => {
  it("builds the three scope kinds", () => {
    expect(stepScope(0)).toEqual({ kind: "step", stepIndex: 0 });
    expect(turnScope("t1")).toEqual({ kind: "turn", turnId: "t1" });
    expect(scopeKey(LESSON_SCOPE)).toBe("lesson");
    expect(scopeKey({ kind: "step", stepIndex: 3 })).toBe("step:3");
    expect(scopeKey({ kind: "turn", turnId: "t1" })).toBe("turn:t1");
  });

  // null, never a clamp: a clamped index would attribute one step's timing to another.
  it("returns null for an out-of-range scope instead of clamping it", () => {
    expect(stepScope(-1)).toBeNull();
    expect(stepScope(MAX_STEP_INDEX + 1)).toBeNull();
    expect(stepScope(1.5)).toBeNull();
    expect(stepScope(MAX_STEP_INDEX)).not.toBeNull();
    expect(turnScope("")).toBeNull();
    expect(turnScope("x".repeat(MAX_TURN_ID_CHARS + 1))).toBeNull();
  });
});

describe("mark", () => {
  it("records a mark that reads back with its scope", () => {
    expect(mark("plan-received", LESSON_SCOPE)).toBe("submitted");
    const samples = snapshot();
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({ name: "plan-received", scope: { kind: "lesson" } });
  });

  // Reported, not written and then silently dropped on read, which is how a mark
  // disappears with nothing anywhere saying so.
  it("reports an invalid scope instead of writing one", () => {
    expect(mark("visual-ready", stepScope(999))).toBe("invalid-scope");
    expect(snapshot()).toHaveLength(0);
  });

  it("keeps marks from different scopes apart", () => {
    mark("step-text-shown", stepScope(0));
    mark("step-text-shown", stepScope(1));
    expect(snapshot().map((s) => scopeKey(s.scope))).toEqual(["step:0", "step:1"]);
  });

  it("ignores marks written by anything else", () => {
    performance.mark("some-other-library-mark");
    mark("plan-received", LESSON_SCOPE);
    expect(snapshot()).toHaveLength(1);
    performance.clearMarks("some-other-library-mark");
  });

  // The honesty guard: a timeline that accepts a mark and keeps nothing must say so.
  it("reports unavailable where the timeline only pretends to work", () => {
    vi.useFakeTimers();
    resetMarks();
    expect(timelineUsable()).toBe(false);
    expect(mark("plan-received", LESSON_SCOPE)).toBe("unavailable");
  });
});

describe("beginRun and runOrigin", () => {
  it("has no origin until a run begins, and never uses 0 as the sentinel", () => {
    expect(runOrigin()).toBeNull();
    beginRun();
    expect(runOrigin()).not.toBeNull();
    expect(typeof runOrigin()).toBe("number");
  });

  // A retry re-bases the epoch. Without clearing, the failed attempt's mark would survive
  // and sinceRunStart would report a negative duration for it.
  it("clears the marks it re-bases, so a second run cannot go negative", () => {
    mark("board-content", LESSON_SCOPE);
    expect(snapshot()).toHaveLength(1);
    beginRun();
    expect(snapshot()).toHaveLength(0);

    mark("board-content", LESSON_SCOPE);
    const delta = sinceRunStart(snapshot(), "board-content", runOrigin());
    expect(delta).not.toBeNull();
    expect(delta).toBeGreaterThanOrEqual(0);
  });

  it("clears every one of its own names", () => {
    for (const name of MARK_NAMES) mark(name, LESSON_SCOPE);
    expect(snapshot()).toHaveLength(MARK_NAMES.length);
    resetMarks();
    expect(snapshot()).toHaveLength(0);
  });
});

describe("pairDeltas", () => {
  it("pairs a start and an end within the same scope", () => {
    mark("step-text-shown", stepScope(0));
    mark("visual-ready", stepScope(0));
    const deltas = pairDeltas(snapshot(), "step-text-shown", "visual-ready");

    expect(deltas).toHaveLength(1);
    expect(deltas[0]?.scope).toEqual({ kind: "step", stepIndex: 0 });
    expect(deltas[0]?.deltaMs).toBeGreaterThanOrEqual(0);
  });

  it("never pairs across scopes", () => {
    mark("step-text-shown", stepScope(0));
    mark("visual-ready", stepScope(1));
    expect(pairDeltas(snapshot(), "step-text-shown", "visual-ready")).toHaveLength(0);
  });

  // First-wins, so a repaired step does not pair its retry's board against its first text.
  it("keeps the first of a repeated mark in one scope", () => {
    mark("step-text-shown", stepScope(0));
    mark("step-text-shown", stepScope(0));
    mark("visual-ready", stepScope(0));
    expect(pairDeltas(snapshot(), "step-text-shown", "visual-ready")).toHaveLength(1);
  });
});

describe("pairCoverage", () => {
  // The denominator. A failed board emits no visual-ready, so without this "zero
  // violations" and "nothing drew at all" are the same answer.
  it("separates a closed pair from a step whose board never appeared", () => {
    mark("step-text-shown", stepScope(0));
    mark("visual-ready", stepScope(0));
    mark("step-text-shown", stepScope(1)); // step 1's picture failed: no visual-ready

    expect(pairCoverage(snapshot(), "step-text-shown", "visual-ready")).toEqual({
      paired: 1,
      halfPaired: 1,
    });
    expect(pairDeltas(snapshot(), "step-text-shown", "visual-ready")).toHaveLength(1);
  });

  it("reports nothing measured as zero on both counts", () => {
    expect(pairCoverage(snapshot(), "step-text-shown", "visual-ready")).toEqual({
      paired: 0,
      halfPaired: 0,
    });
  });
});

describe("sinceRunStart", () => {
  it("is null without a run, and null for a mark that predates the epoch", () => {
    mark("board-content", LESSON_SCOPE);
    const before = snapshot();
    expect(sinceRunStart(before, "board-content", null)).toBeNull();

    // An epoch taken after the mark: the honest answer is null, not a negative number.
    const later = performance.now() + 1000;
    expect(sinceRunStart(before, "board-content", later)).toBeNull();
  });

  it("is null for a mark that was never written", () => {
    beginRun();
    expect(sinceRunStart(snapshot(), "tts-silent", runOrigin())).toBeNull();
  });
});
