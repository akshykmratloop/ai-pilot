import type { LangCode, BoardItem, Level, LessonStep } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { VISUAL_SYSTEM, repairPrompt, runtimeErrorPrompt, visualPrompt } from "./prompts/visual";
import { extractHtml, lintVisual } from "./visualLint";

const VISUAL_MAX_TOKENS = 8000;

export class VisualRejectedError extends Error {
  constructor(readonly problems: string[]) {
    super(`Visual rejected: ${problems.join("; ")}`);
    this.name = "VisualRejectedError";
  }
}

async function generate(llm: LlmProvider, prompt: string, signal?: AbortSignal): Promise<string> {
  const raw = await llm.generateText({
    tier: "visual",
    system: VISUAL_SYSTEM,
    prompt,
    maxTokens: VISUAL_MAX_TOKENS,
    // A picture is drawing, not deliberation; thinking here is pure waiting.
    reasoning: "none",
    ...(signal ? { signal } : {}),
  });
  return extractHtml(raw);
}

/**
 * Who a picture is, carried as one value because the three parts are only meaningful together.
 *
 * This replaced a bare `stepIndex` parameter rather than being added beside it: an index alone
 * could not say WHICH picture, which is why a repair had to invent a step and nothing could be
 * persisted. The caller mints `visualId` before this function is reached, so a picture that
 * fails is still nameable.
 */
export type VisualIdentity = Pick<BoardItem, "visualId" | "stepIndex" | "origin">;

/** Generates one step's picture; one automatic repair attempt when static lint finds problems. */
export async function generateVisual(
  llm: LlmProvider,
  topic: string,
  level: Level,
  lang: LangCode,
  step: LessonStep,
  identity: VisualIdentity,
  signal?: AbortSignal,
  runtimeError?: string,
  /** A repair is a second full visual call: the timing record needs it per step, not inferred. */
  onRepair?: (stepIndex: number) => void,
): Promise<BoardItem> {
  const prompt = runtimeError
    ? runtimeErrorPrompt(topic, level, lang, step, runtimeError)
    : visualPrompt(topic, level, lang, step);
  let html = await generate(llm, prompt, signal);
  let problems = lintVisual(html);
  if (problems.length > 0) {
    onRepair?.(identity.stepIndex);
    html = await generate(llm, repairPrompt(prompt, html, problems), signal);
    problems = lintVisual(html);
  }
  if (problems.length > 0) throw new VisualRejectedError(problems);
  // `step.style` is the single source: the lesson-level choice was already resolved into it at
  // ingest, and a restyle overrides it on the way in. Re-resolving here would discard a restyle
  // whenever the lesson carried an explicit style.
  return {
    ...identity,
    lang,
    style: step.style,
    body: { format: "html", kind: step.visualKind, html },
  };
}
