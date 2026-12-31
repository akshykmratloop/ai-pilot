import {
  ANSWER_VISUAL_INDEX,
  type BoardItem,
  type ClassroomStrings,
  type LessonStep,
} from "@aipilot/protocol";
import { useMemo } from "react";
import { useStrings } from "@/lib/i18n";
import type { ClassroomState, VisualSlot } from "@/lib/classroom/types";
import type { OpeningCardProps } from "./types";

/** Everything the classroom chrome needs that is derived, not held. */
export interface LessonControls {
  step: LessonStep | null;
  lastStep: number;
  canPrevious: boolean;
  canNext: boolean;
  disabled: boolean;
  stageSlot: VisualSlot | null;
  stageCaption: string | null;
  stageItem: BoardItem | null;
  stageIndex: number;
  opening: OpeningCardProps | null;
}

/** The step's own title once there is a plan, the topic until then. */
function openingFor(
  stepTitle: string | null,
  topic: string,
  copy: ClassroomStrings,
): OpeningCardProps {
  return stepTitle === null
    ? { title: topic, note: copy.openingPreparing }
    : { title: stepTitle, note: copy.openingDrawing };
}

/**
 * The chrome's whole derived view, as a pure function.
 *
 * It lives here rather than inline in `ClassroomScreen` for two reasons. The first is measurable:
 * these expressions were most of the component's cyclomatic complexity, which react-doctor flagged.
 * The second matters more — none of it was tested. `ControlBar` has its own tests, but they drive
 * it with explicit props, so nothing asserted that the screen DERIVES those props correctly.
 *
 * `topic` is a separate argument because the fallback at the end reads the prop, not the state:
 * before the first `plan_started` arrives `state.topic` is still empty and the board must show
 * something.
 */
export function deriveLessonControls(
  state: ClassroomState,
  topic: string,
  copy: ClassroomStrings,
): LessonControls {
  const { lesson, planComplete, currentStep, visuals, answer } = state;
  const step = lesson?.steps[currentStep] ?? null;
  const stageSlot = answer?.visual ?? (lesson ? (visuals[currentStep] ?? null) : null);
  const stageItem = stageSlot?.state === "ready" ? stageSlot.item : null;
  const lastStep = lesson ? lesson.steps.length - 1 : 0;

  return {
    step,
    lastStep,
    canPrevious: currentStep > 0,
    /**
     * `!planComplete` is why this is not simply `currentStep < lastStep`: while the planner is
     * still streaming, the last step we know about is not the last step there will be, so Next
     * has to stay live or the student is stuck at the end of a half-arrived plan.
     */
    canNext: lesson !== null && (currentStep < lastStep || !planComplete),
    disabled: lesson === null,
    stageSlot,
    stageCaption: answer?.caption ?? step?.caption ?? null,
    stageItem,
    /**
     * An answer's picture MARKS under the sentinel scope even though it no longer travels under
     * the sentinel index. `usePlayer` opens `step:20`'s pair for it and `markQuery` pairs
     * first-wins per scope, so marking it on the step it sits after would close THAT step's pair
     * with a delta belonging to the answer. The label retires with task 1.9 (see 1.3b's D6).
     */
    stageIndex: stageItem?.origin === "talk" ? ANSWER_VISUAL_INDEX : currentStep,
    // An answer's picture has nothing to write yet; a step always has at least its topic.
    opening: answer?.visual ? null : openingFor(step?.title ?? null, state.topic || topic, copy),
  };
}

/** `deriveLessonControls`, memoised against the state and topic it reads. */
export function useLessonControls(state: ClassroomState, topic: string): LessonControls {
  const copy = useStrings().classroom;
  return useMemo(() => deriveLessonControls(state, topic, copy), [state, topic, copy]);
}
