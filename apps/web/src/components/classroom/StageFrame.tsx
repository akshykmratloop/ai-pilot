"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import type { ClassroomActions, ClassroomPhase } from "@/lib/classroom/types";
import { mark, stepScope } from "@/lib/perf/marks";
import { BlackboardStage } from "./BlackboardStage";
import { FinishedBanner } from "./ClassroomStates";
import { ControlBar } from "./ControlBar";
import type { LessonControls } from "./useLessonControls";
import type { PlayerApi } from "./usePlayer";

export interface StageFrameProps {
  phase: ClassroomPhase;
  /** Forwarded to the stage for the persistent frame; see `BlackboardStageProps`. */
  level: Level;
  lang: LangCode;
  lessonId: string | null;
  controls: LessonControls;
  player: PlayerApi;
  /** The sentence now being spoken, for the board's `@s<N>` cues; -1 fires nothing. */
  cueSentence: number;
  onPrevious: () => void;
  onNext: () => void;
  onReplay: () => void;
  onRepair: ClassroomActions["repairVisual"];
}

/**
 * The board half of the classroom: the picture, the transport under it, the finished banner.
 *
 * Its root IS the grid cell — there is deliberately no wrapper element, and no `children` slot.
 * The fixed-shell chain is `lg:min-h-0` on this `<section>` and `lg:min-h-0 lg:flex-1` on the
 * board box inside it, and that chain only holds while the grid's direct child is the flex
 * column itself. A wrapper would give the shrinking child a parent of automatic height, which is
 * exactly how an app shell starts scrolling the window. The classes are asserted in the test
 * beside this file; jsdom runs no layout, so task 4.7's Playwright `scrollHeight === innerHeight`
 * check is what actually proves the behaviour.
 */
export function StageFrame({
  phase,
  level,
  lang,
  lessonId,
  controls,
  player,
  cueSentence,
  onPrevious,
  onNext,
  onReplay,
  onRepair,
}: StageFrameProps) {
  const {
    stageSlot,
    stageCaption,
    stageItem,
    stageIndex,
    opening,
    canPrevious,
    canNext,
    disabled,
  } = controls;

  return (
    <section className="flex flex-col gap-3 lg:min-h-0">
      <div className="aspect-video lg:aspect-auto lg:min-h-0 lg:flex-1">
        <BlackboardStage
          level={level}
          lang={lang}
          lessonId={lessonId}
          slot={stageSlot}
          opening={opening}
          caption={stageCaption}
          cueSentence={cueSentence}
          paused={phase === "paused" || player.isListening}
          onRuntimeError={(message) => void onRepair(stageItem?.visualId ?? null, message)}
          onVisualReady={() => void mark("visual-ready", stepScope(stageIndex))}
        />
      </div>
      <ControlBar
        phase={phase}
        isPlaying={player.isPlaying}
        canPrevious={canPrevious}
        canNext={canNext}
        isMuted={player.isMuted}
        isListening={player.isListening}
        canListen={player.canListen}
        canSpeak={player.canSpeak}
        disabled={disabled}
        onPrevious={onPrevious}
        onNext={onNext}
        onTogglePlay={player.togglePlay}
        onToggleMute={player.toggleMute}
        onRaiseHand={player.raiseHand}
        onExplainDeeper={player.explainDeeper}
        className="rounded-lg border"
      />
      {phase === "finished" && <FinishedBanner onReplay={onReplay} />}
    </section>
  );
}
