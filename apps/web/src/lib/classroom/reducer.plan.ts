import type { LessonPlan, LessonStep } from "@aipilot/protocol";
import type { ClassroomLesson, ClassroomPhase, ClassroomState, VisualSlot } from "./types";

/** What a step's arrival may change about where the class is standing. */
type Advance = Pick<ClassroomState, "currentStep" | "pendingAdvance">;

/**
 * Adds a step to the ordered, hole-free list, or returns null when that index is already
 * known. Step 0 comes from the opener and the planner's own copy of it arrives later: the
 * words the class is already being taught must not change underneath it.
 */
function withStep(steps: readonly LessonStep[], step: LessonStep): LessonStep[] | null {
  if (steps.some((known) => known.index === step.index)) return null;
  return [...steps, step].sort((a, b) => a.index - b.index);
}

/**
 * The narration ran past the last known step while the plan was still arriving. Moving
 * `currentStep` is what re-fires the player's narration effect, so the class carries on by
 * itself the moment the next step exists.
 */
function advanceFor(state: ClassroomState, steps: readonly LessonStep[]): Advance {
  if (!state.pendingAdvance) return { currentStep: state.currentStep, pendingAdvance: false };
  const next = state.currentStep + 1;
  if (next > steps.length - 1) return { currentStep: state.currentStep, pendingAdvance: true };
  return { currentStep: next, pendingAdvance: false };
}

/** A partial lesson starts teaching at once; any later phase belongs to the student. */
function teachingPhase(phase: ClassroomPhase): ClassroomPhase {
  return phase === "idle" || phase === "planning" ? "teaching" : phase;
}

/** An answer in flight keeps the floor and returns to "finished" when it is done. */
function finishedPhase(phase: ClassroomPhase): ClassroomPhase {
  return phase === "answering" ? "answering" : "finished";
}

/**
 * Keeps every picture the plan still has a step for, and opens a pending slot for the rest.
 *
 * A slot opened here carries no `visualId`: the plan is known before the visual model has been
 * asked for anything, so there is no picture to name yet. The id arrives with `board_item*`.
 */
function visualsFor(
  steps: readonly LessonStep[],
  kept: Readonly<Record<number, VisualSlot>>,
  replacedFrom = Number.POSITIVE_INFINITY,
): Record<number, VisualSlot> {
  const isReplacement = Number.isFinite(replacedFrom);
  const visuals: Record<number, VisualSlot> = {};
  for (const step of steps) {
    // A replaced step's old picture illustrates words that are no longer being taught, so it
    // goes back to pending and the student sees it being redrawn rather than a stale diagram
    // under new narration. Steps below the join keep theirs — that is the point of the join.
    const existing = step.index >= replacedFrom ? undefined : kept[step.index];
    // ...but a kept slot that is still WAITING waits forever, and this is the one path where
    // that happens on success rather than on failure. Switching language aborts the lesson
    // stream that owed the picture (`run()` aborts its own ref and returns silently, with no
    // `request_failed`), and `replanFrom` only draws the steps it rewrote — so nothing will ever
    // fill a below-the-join pending slot. Abandoned here, it shows the failed card instead of
    // promising a picture nobody is drawing.
    if (isReplacement && existing?.state === "pending") {
      visuals[step.index] = { state: "failed", visualId: existing.visualId };
      continue;
    }
    visuals[step.index] = existing ?? { state: "pending", visualId: null };
  }
  return visuals;
}

/**
 * What a plan says about a language switch, if it is one.
 *
 * `replacedFrom` is absent on a first plan, so the chip is only ever set by a switch — and the
 * language it records as "before" is the one the class was actually being taught in, read off
 * the state rather than guessed from the plan.
 */
function langFields(
  state: ClassroomState,
  plan: LessonPlan,
): Pick<ClassroomState, "lang" | "langChip"> {
  if (plan.replacedFrom === undefined) return { lang: state.lang, langChip: state.langChip };
  const lang = plan.lang ?? state.lang;
  if (lang === state.lang) return { lang, langChip: state.langChip };
  return { lang, langChip: { fromStepIndex: plan.replacedFrom, previousLang: state.lang } };
}

/** One step, before the plan: creates the lesson or grows it, and resumes a held narration. */
export function reducePlanStep(state: ClassroomState, step: LessonStep): ClassroomState {
  const steps = withStep(state.lesson?.steps ?? [], step);
  if (!steps) return state;
  const lesson: ClassroomLesson = { title: state.lesson?.title ?? null, steps };
  return {
    ...state,
    lesson,
    visuals: {
      ...state.visuals,
      [step.index]: state.visuals[step.index] ?? { state: "pending", visualId: null },
    },
    phase: teachingPhase(state.phase),
    ...advanceFor(state, steps),
  };
}

/**
 * The whole plan. After `plan_step`s this is a merge: the student's position, chat and
 * pictures are theirs, not the plan's, and wiping them would restart the class. Only a plan
 * that arrives with nothing before it resets.
 */
export function reducePlan(state: ClassroomState, plan: LessonPlan): ClassroomState {
  const lesson: ClassroomLesson = { title: plan.title, steps: plan.steps };
  const base = {
    ...state,
    lessonId: plan.lessonId,
    lesson,
    planComplete: true,
    ...langFields(state, plan),
  };
  if (!state.lesson) {
    return {
      ...base,
      visuals: visualsFor(plan.steps, {}),
      currentStep: 0,
      pendingAdvance: false,
      phase: "teaching",
      answer: null,
      chat: [],
      error: null,
    };
  }
  const { currentStep, pendingAdvance } = advanceFor(state, plan.steps);
  // Narration was holding for a step the finished plan does not have: the lesson really is over.
  return {
    ...base,
    visuals: visualsFor(plan.steps, state.visuals, plan.replacedFrom),
    currentStep,
    pendingAdvance: false,
    phase: pendingAdvance ? finishedPhase(state.phase) : state.phase,
    resumePhase: pendingAdvance ? "finished" : state.resumePhase,
  };
}
