import type { LangCode, BoardItem, Level, LessonStep, VisualKind } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { VISUAL_SYSTEM, repairPrompt, runtimeErrorPrompt, visualPrompt } from "./prompts/visual";
import { extractHtml, lintVisual } from "./visualLint";

export class VisualRejectedError extends Error {
  constructor(readonly problems: string[]) {
    super(`Visual rejected: ${problems.join("; ")}`);
    this.name = "VisualRejectedError";
  }
}

/**
 * The ceiling a picture may spend, and the report that it was hit.
 *
 * The two travel together because the second is what makes the first safe to lower. The old
 * single 8000 was chosen for the largest kind and paid for by every svg; per-kind ceilings cut
 * that, but a picture cut off at its ceiling is a BROKEN picture — K3 exactly — so a truncation
 * has to be counted rather than assumed not to happen.
 */
export interface VisualBudget {
  maxTokens: Record<VisualKind, number>;
  /** Fired when the model stopped at the ceiling instead of finishing. */
  onTruncated?: (kind: VisualKind) => void;
}

/**
 * The budget as the lesson's dependencies carry it.
 *
 * Structurally typed rather than taking `LessonDeps`, so this file stays a leaf: `lessonService`
 * already imports from here, and naming its type here would close the cycle.
 */
export function visualBudget(deps: {
  visualMaxTokens: Record<VisualKind, number>;
  onVisualTruncated?: (kind: VisualKind) => void;
}): VisualBudget {
  return {
    maxTokens: deps.visualMaxTokens,
    ...(deps.onVisualTruncated ? { onTruncated: deps.onVisualTruncated } : {}),
  };
}

async function generate(
  llm: LlmProvider,
  prompt: string,
  kind: VisualKind,
  budget: VisualBudget,
  signal?: AbortSignal,
): Promise<string> {
  const raw = await llm.generateText(
    {
      tier: "visual",
      system: VISUAL_SYSTEM,
      prompt,
      maxTokens: budget.maxTokens[kind],
      // A picture is drawing, not deliberation; thinking here is pure waiting.
      reasoning: "none",
      ...(signal ? { signal } : {}),
    },
    /* `truncated` is already `stop_reason === "max_tokens"` in the vendor mapper, so this reads
       the real reason the model stopped rather than guessing from the output's shape. */
    (usage) => {
      if (usage.truncated) budget.onTruncated?.(kind);
    },
  );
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
  budget: VisualBudget,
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
  const kind = step.visualKind;
  const prompt = runtimeError
    ? runtimeErrorPrompt(topic, level, lang, step, runtimeError)
    : visualPrompt(topic, level, lang, step);
  let html = await generate(llm, prompt, kind, budget, signal);
  let problems = lintVisual(html);
  if (problems.length > 0) {
    onRepair?.(identity.stepIndex);
    html = await generate(llm, repairPrompt(prompt, html, problems), kind, budget, signal);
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
