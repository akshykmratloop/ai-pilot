import type { Level, LessonStep, StepVisual } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { VISUAL_SYSTEM, repairPrompt, visualPrompt } from "./prompts/visual";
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
    ...(signal ? { signal } : {}),
  });
  return extractHtml(raw);
}

/** Generates one step's picture; one automatic repair attempt when static lint finds problems. */
export async function generateVisual(
  llm: LlmProvider,
  topic: string,
  level: Level,
  step: LessonStep,
  stepIndex: number,
  signal?: AbortSignal,
): Promise<StepVisual> {
  const prompt = visualPrompt(topic, level, step);
  let html = await generate(llm, prompt, signal);
  let problems = lintVisual(html);
  if (problems.length > 0) {
    html = await generate(llm, repairPrompt(prompt, html, problems), signal);
    problems = lintVisual(html);
  }
  if (problems.length > 0) throw new VisualRejectedError(problems);
  return { stepIndex, kind: step.visualKind, html };
}
