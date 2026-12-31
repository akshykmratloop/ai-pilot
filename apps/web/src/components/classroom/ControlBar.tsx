"use client";

import type { ClassroomPhase } from "@/lib/classroom/types";
import type { ControlBarProps } from "./types";
import { Button, Chip, IconButton, cx } from "@/components/ui";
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

const PHASE_LABEL: Record<ClassroomPhase, string> = {
  idle: "Idle",
  planning: "Planning",
  teaching: "Teaching",
  paused: "Paused",
  answering: "Answering",
  finished: "Finished",
  error: "Error",
};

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
  return (
    <div
      role="toolbar"
      aria-label="Lesson controls"
      className={cx(
        "flex flex-wrap items-center gap-2 border-t border-border bg-surface p-3",
        className,
      )}
    >
      <IconButton
        label="Previous step"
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
        {isPlaying ? "Pause" : "Play"}
      </Button>

      <IconButton
        label="Next step"
        variant="secondary"
        size="lg"
        disabled={disabled || !canNext}
        onClick={onNext}
      >
        <SkipNextIcon className="w-5 h-5" />
      </IconButton>

      <IconButton
        label={isListening ? "Stop listening" : "Raise hand"}
        variant="secondary"
        size="lg"
        pressed={isListening}
        disabled={disabled || !canListen}
        title={
          !canListen
            ? "Voice input isn't supported in this browser - type your question instead"
            : undefined
        }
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
        Explain deeper
      </Button>

      <IconButton
        label={isMuted ? "Unmute" : "Mute"}
        variant="secondary"
        size="lg"
        pressed={isMuted}
        disabled={disabled || !canSpeak}
        onClick={onToggleMute}
      >
        {isMuted ? <VolumeOffIcon className="w-5 h-5" /> : <VolumeIcon className="w-5 h-5" />}
      </IconButton>

      <div className="ml-auto flex items-center">
        <Chip>{PHASE_LABEL[phase]}</Chip>
      </div>
    </div>
  );
}
