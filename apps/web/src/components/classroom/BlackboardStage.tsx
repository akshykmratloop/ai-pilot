"use client";

import { useLayoutEffect } from "react";
import { Skeleton } from "boneyard-js/react";
import {
  isHtmlVisual,
  isSceneVisual,
  type HtmlBoardItem,
  type SceneBoardItem,
} from "@aipilot/protocol";
import { Blackboard, PersistentBoard, rejectionFor } from "@/visual-runtime";
import { LESSON_SCOPE, mark } from "@/lib/perf/marks";
import { OpeningCard } from "./OpeningCard";
import type { BlackboardStageProps } from "./types";

const BONE_COLOR = "color-mix(in oklab, var(--chalk-dim) 22%, transparent)";

function ChalkDoodle() {
  return (
    <svg viewBox="0 0 48 48" width="32" height="32" className="text-accent-1">
      <path
        d="M 12 24 Q 24 12 36 24 T 24 36"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="18" cy="20" r="2" fill="currentColor" />
      <circle cx="30" cy="20" r="2" fill="currentColor" />
    </svg>
  );
}

function SkeletonFixture() {
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="h-6 w-32 rounded bg-chalk-dim/30" />
      <div className="flex flex-1 flex-col gap-2 rounded bg-chalk-dim/20 p-3">
        <div className="h-4 w-20 rounded bg-chalk-dim/30" />
        <div className="h-3 w-full rounded bg-chalk-dim/20" />
        <div className="h-3 w-full rounded bg-chalk-dim/20" />
      </div>
    </div>
  );
}

interface StageRouting {
  isLoading: boolean;
  isFailed: boolean;
  /** The scene the persistent frame should be SHOWING, or null. */
  sceneItem: SceneBoardItem | null;
  /** The HTML picture a per-visual frame should draw, or null. */
  htmlItem: HtmlBoardItem | null;
}

/**
 * Which renderer owns the box, decided outside the component.
 *
 * A pure function of the slot, both because it is then directly readable and because the four
 * branches inside a component body are what `react-doctor/no-high-complexity-react-function`
 * reports — the component is a render, and this is a decision.
 *
 * **A picture too big to draw is a FAILED picture**, decided here rather than reported back out of
 * the board after it has mounted: `rejectionFor` needs no DOM and no origin, so the stage can make
 * the call before rendering and show the failed card instead of an empty frame. The board keeps the
 * same guard internally for any caller that bypasses this one.
 *
 * **Routed on the guard pair, never on a string.** The frame is mounted below whatever this
 * returns — including when `sceneItem` is null — because unmounting it is what made the board
 * reboot on every pending slot, every failed slot and every HTML answer visual. §3.9 keeps
 * `VISUAL_FORMAT=html` the default, so in practice it stays mounted and hidden for now; that is the
 * state the mixed case has to work in, not an edge of it.
 */
function routeStage(slot: BlackboardStageProps["slot"]): StageRouting {
  const rejected =
    slot?.state === "ready" && isHtmlVisual(slot.item) && rejectionFor(slot.item) !== null;
  const isReady = slot?.state === "ready" && !rejected;
  return {
    isLoading: slot === null || slot.state === "pending",
    isFailed: slot?.state === "failed" || rejected,
    sceneItem: isReady && isSceneVisual(slot.item) ? slot.item : null,
    htmlItem: isReady && isHtmlVisual(slot.item) ? slot.item : null,
  };
}

export function BlackboardStage({
  slot,
  opening = null,
  caption,
  cueSentence = -1,
  paused,
  onRuntimeError,
  onVisualReady,
  level,
  lang,
  lessonId,
  className,
}: BlackboardStageProps) {
  const { isLoading, isFailed, sceneItem, htmlItem } = routeStage(slot);

  /* Marked where the opening card actually paints, not on an SSE event: `plan_started`
     changes no pixel on this board, because the card is built from the topic the URL
     already carried. A mark there would measure time-to-first-SSE-event. */
  const hasOpening = opening !== null;
  useLayoutEffect(() => {
    if (hasOpening) mark("board-content", LESSON_SCOPE);
  }, [hasOpening]);

  return (
    <div
      className={`relative flex h-full w-full min-h-0 flex-col overflow-hidden rounded-lg border-4 border-board-frame bg-board text-chalk ${className || ""}`}
    >
      {isLoading && (
        <>
          {opening ? (
            <OpeningCard title={opening.title} note={opening.note} />
          ) : (
            <Skeleton
              name="blackboard-stage"
              loading
              color={BONE_COLOR}
              darkColor={BONE_COLOR}
              animate="shimmer"
              className="min-h-0 flex-1"
              fixture={<SkeletonFixture />}
            >
              <div className="h-full w-full" />
            </Skeleton>
          )}
          <div role="status" className="sr-only">
            Aria is drawing the board
          </div>
        </>
      )}

      {isFailed && (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <ChalkDoodle />
            <p className="text-base font-medium text-chalk">
              Aria couldn&apos;t draw this one. Keep listening - she&apos;ll explain it out loud.
            </p>
          </div>
        </div>
      )}

      {htmlItem && (
        <Blackboard
          visual={htmlItem}
          paused={paused}
          onRuntimeError={onRuntimeError}
          onReady={onVisualReady}
          className="flex-1"
        />
      )}

      {/*
       * The persistent frame: mounted for the life of the class, never conditionally.
       *
       * `display: none` rather than an unmount, and that distinction is the slice: a hidden iframe
       * keeps its document, its engine and its parsed scenes, while an unmounted one reloads
       * `srcdoc` and starts again. It takes the same layout slot `Blackboard` does — `flex-1` in
       * this column, no wrapper, no absolute positioning — so the HTML path's boxes are unchanged
       * and the skeleton and the failed card still occupy the space when it is hidden.
       */}
      <div
        className="relative min-h-0 flex-1"
        style={sceneItem ? undefined : { display: "none" }}
        data-testid="scene-layer"
      >
        <PersistentBoard
          item={sceneItem}
          level={level}
          lang={lang}
          lessonId={lessonId}
          paused={paused}
          cueSentence={cueSentence}
          visible={sceneItem !== null}
          onRendered={onVisualReady ? () => onVisualReady() : undefined}
          onError={onRuntimeError}
        />
      </div>

      {caption && (
        <div className="pointer-events-none bg-board/80 px-4 py-2 text-center text-base font-display sm:text-lg">
          <p className="line-clamp-2 text-chalk">{caption}</p>
        </div>
      )}
    </div>
  );
}
