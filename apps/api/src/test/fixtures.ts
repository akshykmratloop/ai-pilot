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
});

/**
 * TWO steps, because the opener now supplies step 0: opener + 2 = the 3 steps every
 * existing count assertion was written against. The indices stay deliberately non-zero —
 * they are what proves the server renumbers and never trusts the model's numbering.
 */
export const PLAN_OUTPUT = {
  title: "How plants make food",
  summary: "Plants turn light into sugar.",
  steps: [step(1), step(2)],
};

/** The opener's step: no index, because the server owns it. */
export const OPENER_OUTPUT = {
  title: "Step 0",
  narration: "Narration for step 0.",
  caption: "Caption 0",
  visualBrief: "Draw thing 0",
  visualKind: "svg" as const,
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
    lesson_plan: () => PLAN_OUTPUT,
    teacher_answer: () => ({ narration: "Good question!", caption: "Nice", newVisual: null }),
  };
  return (request) => {
    const responder = overrides[request.schemaName] ?? defaults[request.schemaName];
    if (!responder) throw new Error(`No fake responder for ${request.schemaName}`);
    return responder(request);
  };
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
): LessonDeps & { llm: ScriptedLlmProvider; warnings: string[]; infos: LogLine[] } {
  const base = makeDeps(overrides, text, visualConcurrency);
  return {
    ...base,
    llm: new ScriptedLlmProvider({
      script,
      inner: new FakeLlmProvider(structuredByName(overrides), text),
    }),
  };
}

export function makeDeps(
  overrides: Overrides = {},
  text: TextResponder = () => GOOD_SVG,
  visualConcurrency = 4,
): LessonDeps & { llm: FakeLlmProvider; warnings: string[]; infos: LogLine[] } {
  const warnings: string[] = [];
  const infos: LogLine[] = [];
  return {
    llm: new FakeLlmProvider(structuredByName(overrides), text),
    store: new LessonStore(60_000),
    log: {
      warn: (_context, message) => void warnings.push(message),
      info: (context, message) => void infos.push({ context, message }),
    },
    visualConcurrency,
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
