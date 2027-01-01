import type { LangCode, LessonStep, Level, PlanHeader, StyleChoice } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { resolveStyle } from "./styles/registry";
import { parseLine, takeLines, type Degraded, type PlannerLine } from "./plannerLines";
import { reaskStep } from "./plannerReask";
import { PLANNER_SYSTEM, plannerPrompt } from "./prompts/planner";

/**
 * The planner, one step at a time: step k's picture starts drawing when line k closes
 * instead of when the whole plan is finished. That is the entire reason this file exists.
 *
 * Parsing lives in `plannerLines.ts` and the one recovery call in `plannerReask.ts`, so
 * what is left here is the policy: what to suppress, what to count, and when to stop.
 */

/**
 * Seven, not eight. The opener owns step 0 and `LessonPlanSchema.steps` is `.max(8)`, so an
 * eighth planner line would make the assembled plan fail to parse after a whole lesson had
 * already been generated and paid for.
 */
export const MAX_PLANNER_STEPS = 7;

export const SKIPPED_LINE_MESSAGE = "planner line skipped";
export const FALLBACK_MESSAGE = "planner step field fell back to its default";
export const DIVERGENCE_MESSAGE = "planner wrote a step 0";
export const REASK_FAILED_MESSAGE = "planner line retry failed";

export interface PlannerLogger {
  warn(context: Record<string, unknown>, message: string): void;
}

export interface PlannerStreamDeps {
  llm: LlmProvider;
  topic: string;
  level: Level;
  lang: LangCode;
  log: PlannerLogger;
  /** Caps an unterminated line. Config, never a literal: see `PLANNER_LINE_MAX_BYTES`. */
  maxLineBytes: number;
  signal?: AbortSignal;
  /**
   * The call this stream makes, and how to number what comes back. The defaults are a first
   * plan: `PLANNER_SYSTEM`, steps from 1 because the opener owns 0, and `MAX_PLANNER_STEPS`.
   *
   * Parameterised for the mid-class language switch, which needs identical NDJSON reading,
   * skipping, re-asking and capping against a different prompt and a different starting index.
   * A second copy of this file with two strings changed is how a line parser silently diverges.
   */
  request?: { system: string; prompt: string };
  firstStepIndex?: number;
  maxSteps?: number;
  /** The lesson-level style choice, resolved onto every step as it is offered. */
  style: StyleChoice;
}

export interface PlannerStreamResult {
  /** Null when the model never wrote a usable header line; the caller supplies a fallback. */
  header: PlanHeader | null;
  skipped: number;
  /** §3.3's `step0_divergence`: lines the model numbered 0, which the opener already owns. */
  divergence: number;
  /**
   * Steps whose style or labels the schema had to fall back on, AFTER the parser's normaliser
   * had its chance. Counted separately from `skipped` because nothing was lost — the step was
   * taught — but a rising count means the prompt is not landing, and without it the degrade is
   * invisible: `.catch()` swallows the evidence inside `safeParse`.
   */
  styleFallback: number;
  labelsFallback: number;
}

export interface PlannerStream {
  steps: AsyncGenerator<LessonStep>;
  /** Final once `steps` is exhausted; partial before that. */
  result: () => PlannerStreamResult;
}

export function streamPlanSteps(deps: PlannerStreamDeps): PlannerStream {
  const firstStepIndex = deps.firstStepIndex ?? 1;
  const maxSteps = deps.maxSteps ?? MAX_PLANNER_STEPS;
  const state: PlannerStreamResult & { emitted: number; reasked: boolean } = {
    header: null,
    skipped: 0,
    divergence: 0,
    styleFallback: 0,
    labelsFallback: 0,
    emitted: 0,
    reasked: false,
  };

  // Logged with the schema paths and the line's length, never its content: a planner line
  // carries teaching text built from the student's own topic, and prompts are not logged.
  const skip = (paths: readonly string[], chars: number): void => {
    state.skipped += 1;
    deps.log.warn({ paths, chars }, SKIPPED_LINE_MESSAGE);
  };

  /**
   * Numbering is server-owned, exactly as it was for the structured planner. A line the
   * model numbered 0 is its own attempt at an opening beat, which another call already
   * wrote, so it is dropped BEFORE the positional renumbering below — afterwards the
   * model's claim is gone and the same check would delete its first real step.
   */
  function* offer(step: LessonStep, degraded: readonly Degraded[]): Generator<LessonStep> {
    for (const field of degraded) {
      if (field === "style") state.styleFallback += 1;
      else state.labelsFallback += 1;
      deps.log.warn({ field }, FALLBACK_MESSAGE);
    }
    // Only when step 0 belongs to someone else. A replan from step 0 replaces the whole class
    // including its opening, so there a line numbered 0 is the step that was asked for.
    if (step.index === 0 && firstStepIndex > 0) {
      state.divergence += 1;
      deps.log.warn({}, DIVERGENCE_MESSAGE);
      return;
    }
    state.emitted += 1;
    // Resolved ONCE, here at ingest. Everything downstream trusts `step.style`, which is what
    // lets a restyle override it later without the generator quietly resolving it back.
    yield {
      ...step,
      index: firstStepIndex + state.emitted - 1,
      style: resolveStyle(deps.style, step.style),
    };
  }

  /**
   * One retry per lesson, not per line. A model writing every line too long would otherwise
   * put seven blocking calls on the critical path, which is the opposite of this task.
   */
  async function* retry(
    line: Extract<PlannerLine, { kind: "retry" }>,
    chars: number,
  ): AsyncGenerator<LessonStep> {
    if (state.reasked) {
      skip(line.fields, chars);
      return;
    }
    state.reasked = true;
    try {
      yield* offer(
        await reaskStep(deps.llm, deps.topic, deps.level, deps.lang, line.fields, deps.signal),
        // A re-ask is a fresh structured call, not an NDJSON line, so there is nothing for the
        // parser's normaliser to have rescued or lost.
        [],
      );
    } catch (error) {
      deps.log.warn({ err: error, fields: line.fields }, REASK_FAILED_MESSAGE);
      state.skipped += 1;
    }
  }

  async function* handle(line: string): AsyncGenerator<LessonStep> {
    const parsed = parseLine(line);
    if (parsed.kind === "header") state.header ??= parsed.header;
    else if (parsed.kind === "step") yield* offer(parsed.step, parsed.degraded);
    else if (parsed.kind === "retry") yield* retry(parsed, line.length);
    else skip(parsed.paths, line.length);
  }

  /**
   * The upstream call starts HERE, when `streamPlanSteps` is called — not on the first pull.
   *
   * This is load-bearing and easy to lose. A generator's body does not run until something
   * consumes it, and the consumer only starts after moderation and the opener have returned.
   * The planner is the slow call, so a lazy start would have serialised the three calls §3.3
   * requires to race and quietly undone the whole task. Asking the iterator for its first
   * result is what puts the request on the wire.
   */
  const call = deps.request ?? {
    system: PLANNER_SYSTEM,
    prompt: plannerPrompt(deps.topic, deps.level, deps.lang, deps.style),
  };
  const opened = deps.llm.stream({
    tier: "planner",
    system: call.system,
    prompt: call.prompt,
    maxTokens: 4000,
    // Low effort measured at zero thinking tokens with no loss of plan structure.
    reasoning: "low",
    ...(deps.signal ? { signal: deps.signal } : {}),
  });
  const iterator = opened[Symbol.asyncIterator]();
  const firstDelta = iterator.next();
  // Awaited in `deltas()`. Attached now so a lesson that never consumes the plan — a blocked
  // topic — does not leave an unhandled rejection behind.
  firstDelta.catch(() => undefined);

  async function* deltas(): AsyncGenerator<string> {
    try {
      for (let next = await firstDelta; next.done !== true; next = await iterator.next()) {
        yield next.value;
      }
    } finally {
      // Reached on the step cap and on an abort alike: stop the model call rather than
      // paying for output nobody will read.
      await iterator.return?.();
    }
  }

  async function* run(): AsyncGenerator<LessonStep> {
    let buffer = "";
    for await (const delta of deltas()) {
      buffer += delta;
      const taken = takeLines(buffer, deps.maxLineBytes);
      // Length read before the buffer is replaced, so the log says how much was dropped.
      if (taken.overflow) skip(["(line too long)"], buffer.length);
      buffer = taken.rest;
      for (const line of taken.lines) {
        if (state.emitted >= maxSteps) return;
        yield* handle(line);
      }
    }

    // The last line of a stream has no trailing newline, so without this the final step of
    // every well-formed plan would be silently dropped.
    const tail = buffer.trim();
    if (tail.length > 0 && state.emitted < maxSteps) yield* handle(tail);
  }

  return {
    steps: run(),
    result: () => ({
      header: state.header,
      skipped: state.skipped,
      divergence: state.divergence,
      styleFallback: state.styleFallback,
      labelsFallback: state.labelsFallback,
    }),
  };
}
