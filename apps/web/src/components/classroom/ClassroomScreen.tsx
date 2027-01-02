"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import { useEffect, useState } from "react";
import { AppHeader, ButtonLink, ThemeToggle } from "@/components/ui";
import { useSetLang, useStrings } from "@/lib/i18n";
import { useClassStart } from "@/lib/classroom/useClassStart";
import { useClassroom } from "@/lib/classroom/useClassroom";
import { hasGesture, primeSpeech } from "@/lib/voice/audioUnlock";
import { StageArea } from "./StageArea";
import { LanguageSwitch } from "./LanguageSwitch";
import { SpeedControl } from "./SpeedControl";
import { StyleSwitch } from "./StyleSwitch";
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
    goToStep,
    next,
    previous,
    repairVisual,
    changeLanguage,
    restyleVisual,
    restyling,
    restyleFailed,
  } = classroom;
  const { lesson } = state;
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

  /**
   * Start a class, or pick up the one this tab was already in (K8).
   *
   * The decision, the remembering and the StrictMode guard all live in `useClassStart`; the
   * screen keeps the render.
   */
  useClassStart(classroom, { topic, level, lang, awaitingStart });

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

        {/*
         * One render, not a three-way swap of the stage subtree.
         *
         * `StageArea` keeps the stage mounted through all three phases and overlays the slates,
         * because React remounts an `<iframe>` when its parent element is re-created — which is
         * how the persistent board died on every error→retry.
         */}
        <StageArea
          state={state}
          controls={controls}
          player={player}
          level={level}
          lang={lang}
          awaitingStart={awaitingStart}
          onStart={onStart}
          onRetry={() => void startLesson({ topic, level, lang })}
          onPrevious={previous}
          onNext={next}
          onReplay={() => goToStep(0)}
          onRepair={repairVisual}
          onSelectStep={goToStep}
        />
      </main>
    </>
  );
}
