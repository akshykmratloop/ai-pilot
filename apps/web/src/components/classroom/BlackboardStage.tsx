"use client";

import { useLayoutEffect } from "react";
import { Skeleton } from "boneyard-js/react";
import { isHtmlVisual } from "@aipilot/protocol";
import { Blackboard, rejectionFor } from "@/visual-runtime";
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

export function BlackboardStage({
  slot,
  opening = null,
  caption,
  paused,
  onRuntimeError,
  onVisualReady,
  className,
}: BlackboardStageProps) {
  /*
   * A picture too big to draw is a FAILED picture, decided here rather than reported back out of
   * the board after it has mounted. The check is pure (`rejectionFor` needs no DOM and no origin),
   * so the stage can make it before rendering and show the card below instead of an empty frame.
   * The board keeps the same guard internally for any caller that bypasses this one.
   */
  const rejected =
    slot?.state === "ready" && isHtmlVisual(slot.item) && rejectionFor(slot.item) !== null;
  const isLoading = slot === null || slot.state === "pending";
  const isFailed = slot?.state === "failed" || rejected;
  const isReady = slot?.state === "ready" && !rejected;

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

      {isReady && (
        <Blackboard
          visual={slot.item}
          paused={paused}
          onRuntimeError={onRuntimeError}
          onReady={onVisualReady}
          className="flex-1"
        />
      )}

      {caption && (
        <div className="pointer-events-none bg-board/80 px-4 py-2 text-center text-base font-display sm:text-lg">
          <p className="line-clamp-2 text-chalk">{caption}</p>
        </div>
      )}
    </div>
  );
}
