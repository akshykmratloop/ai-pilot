"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import type { ClassroomActions, ClassroomState } from "@/lib/classroom/types";
import { ClassroomAside } from "./ClassroomAside";
import { ErrorState, StartSlate } from "./ClassroomStates";
import { cueSentenceFor } from "./cueSentence";
import { StageFrame } from "./StageFrame";
import type { LessonControls } from "./useLessonControls";
import type { PlayerApi } from "./usePlayer";

/**
 * The classroom's stage, and the three phases that used to replace it.
 *
 * **Why this component exists at all.** `ClassroomScreen` had a three-way ternary that swapped the
 * entire stage subtree on `awaitingStart` and on `phase === "error"`. React remounts an `<iframe>`
 * — reloading its `srcdoc` — whenever its parent element is re-created, so a board that is supposed
 * to live for the whole class died on both, and error→retry is exactly the transition task 1.8a's
 * first acceptance criterion is about.
 *
 * So the stage container **stays mounted in all three phases and the slates OVERLAY it.** That is
 * the same overlay-don't-replace rule the stage already applies internally for the skeleton and the
 * failed card, lifted one level.
 *
 * It is a separate component rather than twenty more lines in `ClassroomScreen` because that file
 * is already 127 code lines against a 150-line component rule, and `useClassStart.ts` records that
 * this screen was extracted once before for exactly that reason.
 */

export interface StageAreaProps {
  state: ClassroomState;
  controls: LessonControls;
  player: PlayerApi;
  level: Level;
  lang: LangCode;
  awaitingStart: boolean;
  onStart: () => void;
  onRetry: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onReplay: () => void;
  onRepair: ClassroomActions["repairVisual"];
  onSelectStep: (index: number) => void;
}

export function StageArea({
  state,
  controls,
  player,
  level,
  lang,
  awaitingStart,
  onStart,
  onRetry,
  onPrevious,
  onNext,
  onReplay,
  onRepair,
  onSelectStep,
}: StageAreaProps): React.JSX.Element {
  const failed = state.phase === "error";
  const covered = awaitingStart || failed;

  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-none lg:overflow-hidden">
      {/*
       * `inert` while a slate covers it, and that is not cosmetic: the stage renders a
       * `role="status"` live region whenever a slot is loading, so without this a student is told
       * "Aria is drawing the board" about a board they cannot see and cannot reach, and axe runs
       * on this screen. One attribute blocks focus and assistive technology together.
       */}
      <div
        className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1"
        inert={covered || undefined}
        data-testid="stage-grid"
      >
        <StageFrame
          phase={state.phase}
          level={level}
          lang={lang}
          lessonId={state.lessonId}
          controls={controls}
          player={player}
          cueSentence={cueSentenceFor(state, player.caption)}
          onPrevious={onPrevious}
          onNext={onNext}
          onReplay={onReplay}
          onRepair={onRepair}
        />
        <ClassroomAside
          state={state}
          stepTitle={controls.step?.title ?? null}
          disabled={controls.disabled}
          mood={player.mood}
          caption={player.caption}
          interim={player.interim}
          micError={player.micError}
          voiceMissing={player.voiceMissing}
          onSelectStep={onSelectStep}
          onSend={player.sendQuestion}
        />
      </div>

      {covered ? (
        <div className="absolute inset-0 z-10 flex flex-col bg-bg" data-testid="stage-overlay">
          {awaitingStart ? (
            <StartSlate onStart={onStart} />
          ) : (
            <ErrorState error={state.error} onRetry={onRetry} />
          )}
        </div>
      ) : null}
    </div>
  );
}
