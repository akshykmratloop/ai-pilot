import type { BoardItem, LangCode, LessonStep, Level } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
import { SCENE_SYSTEM, sceneRepairPrompt, scenePrompt } from "./prompts/scene";
import { extractScene, lintScene } from "./sceneLint";
import type { VisualIdentity } from "./visualGenerator";

export class SceneRejectedError extends Error {
  constructor(readonly problems: string[]) {
    super(`Scene rejected: ${problems.join("; ")}`);
    this.name = "SceneRejectedError";
  }
}

/**
 * The ceiling a scene may spend, and the report that it was hit.
 *
 * One number, not a per-kind record: a scene has no `VisualKind`, because the engine decides how it
 * is drawn from the preset. The truncation callback is still here for the reason `VisualBudget`
 * gives — a scene cut off at its ceiling is a broken scene, K3 exactly, so it is counted rather
 * than assumed not to happen. It reports as `"scene"` so one column of the timing record holds it.
 */
export interface SceneBudget {
  maxTokens: number;
  onTruncated?: (kind: "scene") => void;
}

/**
 * The budget as the lesson's dependencies carry it.
 *
 * Structurally typed rather than taking `LessonDeps`, so this file stays a leaf — the same reason
 * `visualBudget` gives, and the same reason it matters: `lessonService` imports from here.
 */
export function sceneBudget(deps: {
  sceneMaxTokens: number;
  onVisualTruncated?: (kind: "scene") => void;
}): SceneBudget {
  return {
    maxTokens: deps.sceneMaxTokens,
    ...(deps.onVisualTruncated ? { onTruncated: deps.onVisualTruncated } : {}),
  };
}

async function generate(
  llm: LlmProvider,
  prompt: string,
  budget: SceneBudget,
  signal?: AbortSignal,
): Promise<string> {
  const raw = await llm.generateText(
    {
      // Its own tier, not `visual`: see `ModelTierSchema`. Same model today, separate column.
      tier: "scene",
      system: SCENE_SYSTEM,
      prompt,
      maxTokens: budget.maxTokens,
      // A scene is drawing, not deliberation; thinking here is pure waiting.
      reasoning: "none",
      ...(signal ? { signal } : {}),
    },
    (usage) => {
      if (usage.truncated) budget.onTruncated?.("scene");
    },
  );
  return extractScene(raw);
}

/**
 * Generates one step's scene; one automatic repair attempt when the lint finds problems.
 *
 * A sibling of `generateVisual` rather than a branch inside it, for the reason slice 3 gave for
 * `PersistentBoard` beside `Blackboard`: the HTML path draws every picture the product currently
 * produces and §3.9 keeps `VISUAL_FORMAT=html` the default until the 1.8a gate passes, so reshaping
 * it risks the working path for no delivered benefit. `produceVisual` is the one place that chooses.
 *
 * There is no `runtimeError` parameter, and that is deliberate rather than an omission. A scene
 * cannot throw in the browser the way model-written HTML can — nothing the model wrote executes —
 * so the frame reports `render_error` per `visualId` instead, and a crash prompt would be answering
 * a question the scene path never asks. `produceVisual` logs and drops the field on this path.
 */
export async function generateScene(
  llm: LlmProvider,
  budget: SceneBudget,
  topic: string,
  level: Level,
  lang: LangCode,
  step: LessonStep,
  identity: VisualIdentity,
  signal?: AbortSignal,
  /** A repair is a second full scene call: the timing record needs it per step, not inferred. */
  onRepair?: (stepIndex: number) => void,
): Promise<BoardItem> {
  const prompt = scenePrompt(topic, level, lang, step);
  let { text, problems } = lintScene(await generate(llm, prompt, budget, signal), step.style, lang);

  if (problems.length > 0) {
    onRepair?.(identity.stepIndex);
    const repaired = await generate(llm, sceneRepairPrompt(prompt, text, problems), budget, signal);
    ({ text, problems } = lintScene(repaired, step.style, lang));
  }
  if (problems.length > 0) throw new SceneRejectedError(problems);

  /* `step.style` is the single source, as `generateVisual` documents: the lesson-level choice was
     resolved at ingest and a restyle overrides it on the way in. It is written to `style` AND to
     `body.preset` because `board.ts`'s `superRefine` requires the two to agree — the duplication is
     the sandbox's, which is handed a `Scene` and never a `BoardItem`, and `lintScene` has already
     made the text's own `S` header say the same thing. */
  return {
    ...identity,
    lang,
    style: step.style,
    body: { format: "scene", version: 1, preset: step.style, lang, text, rev: 0 },
  };
}
