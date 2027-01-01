"use client";

import type { ClassroomActions, ClassroomState } from "@/lib/classroom/types";
import { ChatDock } from "./ChatDock";
import { StepRail } from "./StepRail";
import { TeacherPanel } from "./TeacherPanel";
import type { TeacherMood } from "./types";
import type { Caption } from "./useCaptionTrack";

export interface ClassroomAsideProps {
  state: ClassroomState;
  stepTitle: string | null;
  disabled: boolean;
  mood: TeacherMood;
  caption: Caption | null;
  interim: string;
  /**
   * A prop, not a hook call: the microphone belongs to `usePlayer`, which owns the recogniser and
   * turns its error code into a sentence a child can read (`micMessage.ts`). This component only
   * shows the sentence, so a test drives it by passing one.
   */
  micError: string | null;
  /** Same rule as `micError`: the player owns the synthesiser, this component only reports it. */
  voiceMissing: boolean;
  onSelectStep: ClassroomActions["goToStep"];
  onSend: (question: string) => void;
}

/**
 * The right-hand half of the classroom: Aria, the step rail, the notebook, and whatever the
 * microphone has to say.
 *
 * Like `StageFrame`, its root IS the grid cell. The chain is `lg:min-h-0` here and
 * `lg:min-h-0 lg:flex-1` on the chat box; the test beside this file asserts both classes, and
 * jsdom performs no layout, so the real gate stays task 4.7's Playwright shell check.
 */
export function ClassroomAside({
  state,
  stepTitle,
  disabled,
  mood,
  caption,
  interim,
  micError,
  voiceMissing,
  onSelectStep,
  onSend,
}: ClassroomAsideProps) {
  const { phase, lesson, visuals, currentStep, chat, answer, langChip } = state;

  return (
    <aside className="flex flex-col gap-3 lg:min-h-0">
      <TeacherPanel
        mood={mood}
        caption={caption}
        stepTitle={stepTitle}
        isPlanning={phase === "planning" || phase === "idle"}
        voiceMissing={voiceMissing}
        className="shrink-0"
      />
      {/* Unconditional: `lesson` is null until the first `plan_step`, so gating on it
          hid the rail during planning instead of showing its skeleton. */}
      <StepRail
        steps={lesson?.steps ?? []}
        visuals={visuals}
        currentStep={currentStep}
        langChip={langChip}
        onSelect={onSelectStep}
        className="max-h-40 shrink-0 rounded-lg border bg-surface lg:max-h-32"
      />
      <div className="h-72 overflow-hidden rounded-lg border border-border lg:h-auto lg:min-h-0 lg:flex-1">
        <ChatDock
          messages={chat}
          disabled={disabled}
          isBusy={phase === "answering" && answer === null}
          interim={interim}
          onSend={onSend}
        />
      </div>
      {micError && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {micError}
        </p>
      )}
    </aside>
  );
}
