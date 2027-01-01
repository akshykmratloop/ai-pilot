"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import { useEffect, useState } from "react";
import { AppHeader, ButtonLink, ThemeToggle } from "@/components/ui";
import { useSetLang, useStrings } from "@/lib/i18n";
import { useClassroom } from "@/lib/classroom/useClassroom";
import { hasGesture, primeSpeech } from "@/lib/voice/audioUnlock";
import { ClassroomAside } from "./ClassroomAside";
import { ErrorState, StartSlate } from "./ClassroomStates";
import { LanguageSwitch } from "./LanguageSwitch";
import { SpeedControl } from "./SpeedControl";
import { StyleSwitch } from "./StyleSwitch";
import { StageFrame } from "./StageFrame";
import { useLessonControls } from "./useLessonControls";
import { usePlayer } from "./usePlayer";

export interface ClassroomScreenProps {
  topic: string;
  level: Level;
  lang: LangCode;
}

export function ClassroomScreen({ topic, level, lang }: ClassroomScreenProps) {
  const copy = useStrings().classroom;
  const classroom = useClassroom();
  const player = usePlayer(classroom);
  const {
    state,
    startLesson,
    reset,
    goToStep,
    next,
    previous,
    repairVisual,
    changeLanguage,
    restyleVisual,
    restyling,
    restyleFailed,
  } = classroom;
  const { phase, lesson, error } = state;
  const controls = useLessonControls(state, topic);
  const setUiLang = useSetLang();

  /**
   * Both halves of a switch, in this order on purpose.
   *
   * The chrome answers the press immediately — it is a UI preference and the student should see
   * it move — while the lesson only changes once the server has re-planned the rest of it. For
   * those seconds the two genuinely disagree, which is why `ClassroomState.lang` is separate
   * from the provider's. If the request fails, `request_failed` puts the reason in the notebook
   * in the language the student just chose, which is the one they can read.
   */
  const onLanguageChange = (next: LangCode) => {
    setUiLang(next);
    void changeLanguage(next);
  };

  /**
   * A lesson opened with no gesture behind it waits for one (requirement D1, deviation D7).
   *
   * Decided in an effect rather than in the initial state, because `navigator` does not exist
   * during the server render and a first client render that disagreed with the server's would be a
   * hydration mismatch. The gate therefore starts closed — exactly today's behaviour — and only a
   * browser that reports no activation opens it, which is also why every existing auto-start test
   * is unchanged: jsdom exposes no `navigator.userActivation`.
   */
  const [awaitingStart, setAwaitingStart] = useState(false);
  useEffect(() => {
    if (!hasGesture()) setAwaitingStart(true);
  }, []);

  useEffect(() => {
    if (awaitingStart) return;
    // Deferred a tick so React StrictMode's mount/unmount/mount never fires a second paid lesson request.
    //
    // The options object is built INSIDE the effect and the deps stay primitives. Hoisting it to
    // a `const` in the body would make it a fresh identity on every render, and a fresh identity
    // in this array fires a PAID lesson request per render — the one way this refactor could cost
    // real money.
    const timer = setTimeout(() => void startLesson({ topic, level, lang }), 0);
    return () => {
      clearTimeout(timer);
      reset();
    };
  }, [topic, level, lang, startLesson, reset, awaitingStart]);

  const onStart = () => {
    primeSpeech();
    setAwaitingStart(false);
  };

  return (
    <>
      <AppHeader
        actions={
          <>
            <LanguageSwitch lang={state.lang} onChange={onLanguageChange} busy={state.streaming} />
            <SpeedControl
              speed={player.speed}
              onSlower={player.speakSlower}
              onFaster={player.speakFaster}
            />
            <StyleSwitch
              item={controls.stageItem}
              onChange={(style) => void restyleVisual(controls.stageItem, style)}
              busy={restyling !== null}
            />
            <ButtonLink href="/" variant="secondary" size="sm">
              {copy.newTopic}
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

        {/*
         * A restyle that failed, said once and without touching the board.
         *
         * `status` rather than `alert`: the picture the student had is still on screen and
         * nothing is broken, so this must not interrupt the narration being spoken. It stays
         * until the next style is tried — which is also what clears it — because a notice that
         * vanishes on a timer is how a child never learns why nothing changed.
         */}
        {restyleFailed ? (
          <p
            role="status"
            className="shrink-0 border-b border-border bg-surface-2 px-4 py-2 text-sm text-text-dim sm:px-6"
          >
            {copy.restyleFailed}
          </p>
        ) : null}

        {awaitingStart ? (
          <StartSlate onStart={onStart} />
        ) : phase === "error" ? (
          <ErrorState error={error} onRetry={() => void startLesson({ topic, level, lang })} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-none lg:overflow-hidden">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 sm:p-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
              <StageFrame
                phase={phase}
                controls={controls}
                player={player}
                onPrevious={previous}
                onNext={next}
                onReplay={() => goToStep(0)}
                onRepair={repairVisual}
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
                onSelectStep={goToStep}
                onSend={player.sendQuestion}
              />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
