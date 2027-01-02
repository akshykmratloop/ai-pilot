import type { BoardItem, LangCode, LessonStep, Level, VisualKind } from "@aipilot/protocol";
import type { LlmProvider } from "../../providers/llm/base";
/* The repo's own narrow logger (warn + info), not pino's: it is what `LessonDeps.log` is, and it is
   narrow on purpose so a test can stub two methods instead of a whole pino instance. */
import type { Logger } from "../visualEvents";
import { generateScene, sceneBudget } from "./sceneGenerator";
import { generateVisual, visualBudget, type VisualIdentity } from "./visualGenerator";

/**
 * The ONE place that chooses between the two producers.
 *
 * Every call site — `stepVisuals`, `questionService`, `redraw` — goes through here, so flipping
 * `VISUAL_FORMAT` flips all three at once and no site can be left on the old path by accident. The
 * two generators stay siblings rather than one function with a branch, for the reason slice 3 gave
 * for `PersistentBoard` beside `Blackboard`: the HTML path draws every picture the product
 * currently produces, and reshaping it risks the working path for no delivered benefit.
 */

/** What this needs from `LessonDeps`, structurally, so it stays a leaf of the dependency graph. */
export interface ProducerDeps {
  llm: LlmProvider;
  log: Logger;
  visualFormat: "scene" | "html";
  visualMaxTokens: Record<VisualKind, number>;
  sceneMaxTokens: number;
  onVisualTruncated?: (kind: VisualKind | "scene") => void;
  onRepair?: (stepIndex: number) => void;
}

export interface ProduceOptions {
  signal?: AbortSignal;
  /**
   * A browser error from a previous HTML attempt, which the scene path cannot use.
   *
   * Carried explicitly rather than hidden, because `redraw.ts` passes it on every repair and a
   * parameter silently ignored on one of two paths is how a repair quietly stops repairing. On the
   * scene path it is LOGGED and dropped: nothing the model wrote executes in the frame, so there is
   * no crash to rewrite around — the frame reports `render_error` per `visualId` instead.
   */
  runtimeError?: string;
}

export async function produceVisual(
  deps: ProducerDeps,
  topic: string,
  level: Level,
  lang: LangCode,
  step: LessonStep,
  identity: VisualIdentity,
  options: ProduceOptions = {},
): Promise<BoardItem> {
  if (deps.visualFormat === "html") {
    return generateVisual(
      deps.llm,
      visualBudget(deps),
      topic,
      level,
      lang,
      step,
      identity,
      options.signal,
      options.runtimeError,
      deps.onRepair,
    );
  }

  if (options.runtimeError !== undefined) {
    deps.log.info(
      {
        stepIndex: identity.stepIndex,
        visualId: identity.visualId,
        reason: "scene_has_no_runtime",
      },
      "dropping runtimeError: a scene is data, so the frame reports render_error instead",
    );
  }

  return generateScene(
    deps.llm,
    sceneBudget(deps),
    topic,
    level,
    lang,
    step,
    identity,
    options.signal,
    deps.onRepair,
  );
}
