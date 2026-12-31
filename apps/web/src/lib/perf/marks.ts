import { MAX_STEP_INDEX } from "@aipilot/protocol";
import { z } from "zod";

/**
 * Client-side timing marks. The server's `lesson timing` line is the primary measurement;
 * these are the cross-check, and the only place that can see what the child actually saw.
 */
export const MARK_NAMES = [
  "board-content",
  /**
   * The first `plan_step` — the first teaching content the child receives.
   *
   * `plan-received` kept its name and changed its meaning in the same commit: the planner
   * streams one step per line, so `plan` now arrives AFTER every step and after some
   * pictures. Read `first-step-received` where a recording from before that change would
   * have had you read `plan-received`.
   */
  "first-step-received",
  "plan-received",
  "step-text-shown",
  "visual-ready",
  "transcript-final",
  "speech-onset",
  "speech-offset",
  "tts-speak-called",
  "tts-onstart",
  "tts-cancel-called",
  "tts-silent",
  "first-transformed-frame",
] as const;
export type MarkName = (typeof MARK_NAMES)[number];

const MARK_SET: ReadonlySet<string> = new Set(MARK_NAMES);

export const MAX_TURN_ID_CHARS = 64;

export const MarkScopeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("step"),
    /**
     * Bounded by the step ceiling, not by `ANSWER_VISUAL_INDEX`.
     *
     * Both are 20, so this is not a behaviour change — it is what keeps the bound alive. This
     * read the sentinel, which task 1.9 deletes, and 1.9's file list does not include this
     * file; the bound would have gone with it. An answer's picture still marks under
     * `step:20` (see `usePlayer.ts`), but that is the sentinel being used as a scope label,
     * which is a separate thing from the ceiling and retires separately.
     */
    stepIndex: z.number().int().min(0).max(MAX_STEP_INDEX),
  }),
  z.object({ kind: z.literal("turn"), turnId: z.string().min(1).max(MAX_TURN_ID_CHARS) }),
  z.object({ kind: z.literal("lesson") }),
]);
export type MarkScope = z.infer<typeof MarkScopeSchema>;

export const LESSON_SCOPE: MarkScope = { kind: "lesson" };

/**
 * `submitted` is an attempt, not a receipt: a stubbed timeline accepts marks it never
 * keeps. `unavailable` is what a fake-timer or old-Safari environment reports, so a green
 * test can never be mistaken for a measured one.
 */
export type MarkOutcome = "submitted" | "unavailable" | "invalid-scope" | "failed";

/** null, never a throw and never a clamp, when the value is outside the schema's bounds. */
export function stepScope(stepIndex: number): MarkScope | null {
  const parsed = MarkScopeSchema.safeParse({ kind: "step", stepIndex });
  return parsed.success ? parsed.data : null;
}

export function turnScope(turnId: string): MarkScope | null {
  const parsed = MarkScopeSchema.safeParse({ kind: "turn", turnId });
  return parsed.success ? parsed.data : null;
}

export function scopeKey(scope: MarkScope): string {
  if (scope.kind === "step") return `step:${scope.stepIndex}`;
  if (scope.kind === "turn") return `turn:${scope.turnId}`;
  return "lesson";
}

const PROBE_NAME = "aria-timeline-probe";
let usable: boolean | null = null;

/**
 * Writes one throwaway mark and checks it reads back.
 *
 * Under `vi.useFakeTimers()` the global `performance` is replaced by a stub where `mark`,
 * `getEntriesByType` and `now` are all functions and none of them throw — but nothing is
 * ever stored. A `typeof === "function"` check passes there and would report a mark that
 * does not exist, which is the single most likely way this module reports a measurement
 * it never took. Cached, so the probe runs once per page.
 */
export function timelineUsable(): boolean {
  if (usable !== null) return usable;
  try {
    const perf = globalThis.performance;
    perf.clearMarks(PROBE_NAME);
    perf.mark(PROBE_NAME);
    usable = perf.getEntriesByName(PROBE_NAME, "mark").length > 0;
    perf.clearMarks(PROBE_NAME);
  } catch {
    usable = false;
  }
  return usable;
}

/** A null scope is reported, not written and then silently dropped on read. */
export function mark(name: MarkName, scope: MarkScope | null): MarkOutcome {
  if (scope === null) return "invalid-scope";
  if (!timelineUsable()) return "unavailable";
  try {
    globalThis.performance.mark(name, { detail: { scope } });
    return "submitted";
  } catch {
    return "failed";
  }
}

let origin: number | null = null;

/** Starts a run and clears the marks it re-bases, so a retry cannot produce a negative. */
export function beginRun(): void {
  if (!timelineUsable()) return;
  origin = globalThis.performance.now();
  for (const name of MARK_NAMES) globalThis.performance.clearMarks(name);
}

/** null = no run begun. Never 0-as-sentinel: `performance.now()` really can be 0. */
export function runOrigin(): number | null {
  return origin;
}

/** Clears only this module's marks; a foreign mark is none of our business. */
export function resetMarks(): void {
  origin = null;
  usable = null;
  try {
    for (const name of MARK_NAMES) globalThis.performance.clearMarks(name);
  } catch {
    /* A timeline that cannot clear cannot have stored anything either. */
  }
}

export { MARK_SET };
