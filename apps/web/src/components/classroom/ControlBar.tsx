"use client";

import type { ClassroomStrings } from "@aipilot/protocol";
import type { ClassroomPhase } from "@/lib/classroom/types";
import type { ControlBarProps } from "./types";
import { Button, Chip, IconButton, cx } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import {
  PlayIcon,
  PauseIcon,
  SkipBackIcon,
  SkipNextIcon,
  VolumeIcon,
  VolumeOffIcon,
  MicIcon,
  SparklesIcon,
} from "./classroomIcons";

function phaseLabels(copy: ClassroomStrings): Record<ClassroomPhase, string> {
  return {
    idle: copy.phaseIdle,
    planning: copy.phasePlanning,
    teaching: copy.phaseTeaching,
    paused: copy.phasePaused,
    answering: copy.phaseAnswering,
    finished: copy.phaseFinished,
    error: copy.phaseError,
  };
}

export function ControlBar({
  phase,
  isPlaying,
  canPrevious,
  canNext,
  isMuted,
  isListening,
  canListen,
  canSpeak,
  disabled,
  onPrevious,
  onNext,
  onTogglePlay,
  onToggleMute,
  onRaiseHand,
  onExplainDeeper,
  className,
}: ControlBarProps) {
  const copy = useStrings().classroom;

  return (
    <div
      role="toolbar"
      aria-label={copy.controlsLabel}
      className={cx(
        "flex flex-wrap items-center gap-2 border-t border-border bg-surface p-3",
        className,
      )}
    >
      <IconButton
        label={copy.previousStep}
        variant="secondary"
        size="lg"
        disabled={disabled || !canPrevious}
        onClick={onPrevious}
      >
        <SkipBackIcon className="w-5 h-5" />
      </IconButton>

      <Button
        variant="primary"
        size="lg"
        disabled={disabled}
        onClick={onTogglePlay}
        leadingIcon={
          isPlaying ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />
        }
      >
        {isPlaying ? copy.pause : copy.play}
      </Button>

      <IconButton
        label={copy.nextStep}
        variant="secondary"
        size="lg"
        disabled={disabled || !canNext}
        onClick={onNext}
      >
        <SkipNextIcon className="w-5 h-5" />
      </IconButton>

      <IconButton
        label={isListening ? copy.stopListening : copy.raiseHand}
        variant="secondary"
        size="lg"
        pressed={isListening}
        disabled={disabled || !canListen}
        title={!canListen ? copy.micUnsupportedTitle : undefined}
        onClick={onRaiseHand}
      >
        <MicIcon className="w-5 h-5" />
      </IconButton>

      <Button
        variant="secondary"
        size="lg"
        disabled={disabled}
        onClick={onExplainDeeper}
        leadingIcon={<SparklesIcon className="w-5 h-5" />}
      >
        {copy.explainDeeper}
      </Button>

      <IconButton
        label={isMuted ? copy.unmute : copy.mute}
        variant="secondary"
        size="lg"
        pressed={isMuted}
        disabled={disabled || !canSpeak}
        onClick={onToggleMute}
      >
        {isMuted ? <VolumeOffIcon className="w-5 h-5" /> : <VolumeIcon className="w-5 h-5" />}
      </IconButton>

      <div className="ml-auto flex items-center">
        <Chip>{phaseLabels(copy)[phase]}</Chip>
      </div>
    </div>
  );
}
