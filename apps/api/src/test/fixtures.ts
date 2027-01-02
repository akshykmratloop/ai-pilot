import type { LessonEvent } from "@aipilot/protocol";
import { FakeLlmProvider } from "../providers/llm/fake/provider";
import type { StructuredResponder, TextResponder } from "../providers/llm/fake/provider";
import { LessonStore } from "../services/lessonStore";
import type { LessonDeps } from "../services/lessonService";
import { ScriptedLlmProvider, type Script } from "./scriptedProvider";

export const GOOD_SVG =
  "<svg viewBox='0 0 10 10'><circle cx='5' cy='5' r='3' fill='var(--chalk)'/></svg>";

export const step = (n: number) => ({
  index: 10 + n,
  title: `Step ${n}`,
  narration: `Narration for step ${n}.`,
  caption: `Caption ${n}`,
  visualBrief: `Draw thing ${n}`,
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
});

export const PLAN_HEADER = {
  title: "How plants make food",
  summary: "Plants turn light into sugar.",
};

/**
 * TWO steps, because the opener now supplies step 0: opener + 2 = the 3 steps every
 * existing count assertion was written against. The indices stay deliberately non-zero —
 * they are what proves the server renumbers and never trusts the model's numbering.
 */
export const PLAN_STEPS = [step(1), step(2)];

/** The planner's wire format: header line first, then one JSON step per line. */
export const PLAN_NDJSON = [PLAN_HEADER, ...PLAN_STEPS]
  .map((line) => JSON.stringify(line))
  .join("\n");

/** The opener's step: no index, because the server owns it. */
export const OPENER_OUTPUT = {
  title: "Step 0",
  narration: "Narration for step 0.",
  caption: "Caption 0",
  visualBrief: "Draw thing 0",
  visualKind: "svg" as const,
  style: "flat_vector" as const,
  labels: [],
};

type Overrides = Partial<Record<string, (request: Parameters<StructuredResponder>[0]) => unknown>>;

export interface LogLine {
  context: Record<string, unknown>;
  message: string;
}

export function structuredByName(overrides: Overrides = {}): StructuredResponder {
  const defaults: Overrides = {
    moderation_verdict: () => ({ allowed: true, reason: "Fine for class." }),
    lesson_opener: () => OPENER_OUTPUT,
    lesson_step_retry: () => OPENER_OUTPUT,
    lesson_reduced_plan: () => ({ ...PLAN_HEADER, steps: [OPENER_OUTPUT] }),
    teacher_answer: () => ({ narration: "Good question!", caption: "Nice", newVisual: null }),
  };
  return (request) => {
    const responder = overrides[request.schemaName] ?? defaults[request.schemaName];
    if (!responder) throw new Error(`No fake responder for ${request.schemaName}`);
    return responder(request);
  };
}

/**
 * The planner tier answers NDJSON, everything else draws a picture.
 *
 * Applied OVER whatever text responder a test supplies, because almost every one of them is
 * written for the picture path (`request.prompt.includes("Draw thing 2")`) and would
 * otherwise hand the planner an SVG — sending every lesson down the reduced-plan path while
 * the test still passed. A test that wants to control the planner passes `plannerText`.
 */
function byTier(text: TextResponder, plannerText: TextResponder): TextResponder {
  return (request) => (request.tier === "planner" ? plannerText(request) : text(request));
}

/**
 * Same deps, but with a provider whose calls can be held open. The fake cannot express a
 * SLOW answer — its responder is synchronous, so an async one would be handed to
 * `schema.safeParse` as a promise and fail validation — and "the planner is still thinking"
 * is exactly the condition the opener exists to run underneath.
 */
export function makeScriptedDeps(
  script: Script,
  overrides: Overrides = {},
  text: TextResponder = () => GOOD_SVG,
  visualConcurrency = 4,
  plannerText: TextResponder = () => PLAN_NDJSON,
): LessonDeps & { llm: ScriptedLlmProvider; warnings: string[]; infos: LogLine[] } {
  const base = makeDeps(overrides, text, visualConcurrency, plannerText);
  return {
    ...base,
    llm: new ScriptedLlmProvider({
      script,
      inner: new FakeLlmProvider(structuredByName(overrides), byTier(text, plannerText)),
    }),
  };
}

export function makeDeps(
  overrides: Overrides = {},
  text: TextResponder = () => GOOD_SVG,
  visualConcurrency = 4,
  plannerText: TextResponder = () => PLAN_NDJSON,
): LessonDeps & { llm: FakeLlmProvider; warnings: string[]; infos: LogLine[] } {
  const warnings: string[] = [];
  const infos: LogLine[] = [];
  return {
    llm: new FakeLlmProvider(structuredByName(overrides), byTier(text, plannerText)),
    store: new LessonStore(60_000),
    log: {
      warn: (_context, message) => void warnings.push(message),
      info: (context, message) => void infos.push({ context, message }),
    },
    visualConcurrency,
    // The shipped defaults, so a test asserting a budget asserts the real one.
    visualMaxTokens: { svg: 3500, canvas: 5000, three: 6000 },
    // The shipped default: every existing test asserts the HTML path, and a fixture that
    // quietly switched producers would have rewritten what 600-odd assertions are about.
    visualFormat: "html",
    sceneMaxTokens: 1200,
    plannerLineMaxBytes: 8_000,
    // Long enough that no test hedges by accident, and tests about the hedge set it low.
    step0HedgeMs: 60_000,
    // Off by default, matching the shipped default: the exact-sequence assertions throughout
    // this suite describe the wire as it is actually served, not as a flag could make it.
    eventsLegacy: false,
    warnings,
    // Kept whole, not just the message: the lesson timing record is an info line and the
    // tests assert its fields.
    infos,
  };
}

export async function collect(events: AsyncGenerator<LessonEvent>): Promise<LessonEvent[]> {
  const out: LessonEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

export const noAbort = () => new AbortController().signal;
