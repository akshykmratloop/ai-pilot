"use client";

import { ANSWER_VISUAL_INDEX, type Level } from "@aipilot/protocol";
import { useEffect } from "react";
import { AppHeader, ButtonLink, ThemeToggle } from "@/components/ui";
import { useClassroom } from "@/lib/classroom/useClassroom";
import { mark, stepScope } from "@/lib/perf/marks";
import { BlackboardStage } from "./BlackboardStage";
import { ChatDock } from "./ChatDock";
import { ErrorState, FinishedBanner } from "./ClassroomStates";
import { ControlBar } from "./ControlBar";
import { StepRail } from "./StepRail";
import { TeacherPanel } from "./TeacherPanel";
import type { OpeningCardProps } from "./types";
import { usePlayer } from "./usePlayer";

export interface ClassroomScreenProps {
  topic: string;
  level: Level;
}

/** The step's own title once there is a plan, the topic until then. */
function openingFor(stepTitle: string | null, topic: string): OpeningCardProps {
  return stepTitle === null
    ? { title: topic, note: "Aria is getting the class ready." }
    : { title: stepTitle, note: "Aria is drawing this one." };
}

export function ClassroomScreen({ topic, level }: ClassroomScreenProps) {
  const classroom = useClassroom();
  const player = usePlayer(classroom);
  const { state, startLesson, reset, goToStep, next, previous, repairVisual } = classroom;
  const { phase, lesson, planComplete, currentStep, visuals, answer, chat, error } = state;

  useEffect(() => {
    // Deferred a tick so React StrictMode's mount/unmount/mount never fires a second paid lesson request.
    //
    // The options object is built INSIDE the effect and the deps stay primitives. Hoisting it to
    // a `const` in the body would make it a fresh identity on every render, and a fresh identity
    // in this array fires a PAID lesson request per render — the one way this refactor could cost
    // real money.
    const timer = setTimeout(() => void startLesson({ topic, level }), 0);
    return () => {
      clearTimeout(timer);
      reset();
    };
  }, [topic, level, startLesson, reset]);

  const step = lesson?.steps[currentStep] ?? null;
  const stageSlot = answer?.visual ?? (lesson ? (visuals[currentStep] ?? null) : null);
  const stageCaption = answer?.caption ?? step?.caption ?? null;
  const lastStep = lesson ? lesson.steps.length - 1 : 0;
  const stageItem = stageSlot?.state === "ready" ? stageSlot.item : null;
  /**
   * An answer's picture still MARKS under the sentinel scope, even though it no longer travels
   * under the sentinel index. `usePlayer` opens `step:20`'s pair for it and `markQuery` pairs
   * first-wins per scope, so marking it on the step it sits after would close THAT step's pair
   * with a delta belonging to the answer. The scope label retires with task 1.9, not here.
   */
  const stageIndex = stageItem?.origin === "talk" ? ANSWER_VISUAL_INDEX : currentStep;
  // An answer's picture has nothing to write yet; a step always has at least its topic.
  const opening = answer?.visual ? null : openingFor(step?.title ?? null, state.topic || topic);

  return (
    <>
      <AppHeader
        actions={
          <>
            <ButtonLink href="/" variant="secondary" size="sm">
              New topic
            </ButtonLink>
            <ThemeToggle />
          </>
        }
      />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border bg-surface px-4 py-3 sm:px-6">
          <h1 className="truncate font-display text-lg font-bold text-text">
            {lesson?.title ?? topic}
          </h1>
          <span className="shrink-0 text-sm font-medium capitalize text-text-dim">{level}</span>
        </div>

        {phase === "error" ? (
          <ErrorState error={error} onRetry={() => void startLesson({ topic, level })} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-none lg:overflow-hidden">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
              <section className="flex flex-col gap-3 lg:min-h-0">
                <div className="aspect-video lg:aspect-auto lg:min-h-0 lg:flex-1">
                  <BlackboardStage
                    slot={stageSlot}
                    opening={opening}
                    caption={stageCaption}
                    paused={phase === "paused" || player.isListening}
                    onRuntimeError={(message) =>
                      void repairVisual(stageItem?.visualId ?? null, message)
                    }
                    onVisualReady={() => void mark("visual-ready", stepScope(stageIndex))}
                  />
                </div>
                <ControlBar
                  phase={phase}
                  isPlaying={player.isPlaying}
                  canPrevious={currentStep > 0}
                  canNext={lesson !== null && (currentStep < lastStep || !planComplete)}
                  isMuted={player.isMuted}
                  isListening={player.isListening}
                  canListen={player.canListen}
                  canSpeak={player.canSpeak}
                  disabled={lesson === null}
                  onPrevious={previous}
                  onNext={next}
                  onTogglePlay={player.togglePlay}
                  onToggleMute={player.toggleMute}
                  onRaiseHand={player.raiseHand}
                  onExplainDeeper={player.explainDeeper}
                  className="rounded-lg border"
                />
                {phase === "finished" && <FinishedBanner onReplay={() => goToStep(0)} />}
              </section>

              <aside className="flex flex-col gap-3 lg:min-h-0">
                <TeacherPanel
                  mood={player.mood}
                  speech={player.speech}
                  stepTitle={step?.title ?? null}
                  isPlanning={phase === "planning" || phase === "idle"}
                  className="shrink-0"
                />
                {/* Unconditional: `lesson` is null until the first `plan_step`, so gating on it
                    hid the rail during planning instead of showing its skeleton. */}
                <StepRail
                  steps={lesson?.steps ?? []}
                  visuals={visuals}
                  currentStep={currentStep}
                  onSelect={goToStep}
                  className="max-h-40 shrink-0 rounded-lg border bg-surface lg:max-h-32"
                />
                <div className="h-72 overflow-hidden rounded-lg border border-border lg:h-auto lg:min-h-0 lg:flex-1">
                  <ChatDock
                    messages={chat}
                    disabled={lesson === null}
                    isBusy={phase === "answering" && answer === null}
                    interim={player.interim}
                    onSend={player.sendQuestion}
                  />
                </div>
                {player.micError && (
                  <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
                    {player.micError}
                  </p>
                )}
              </aside>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
