"use client";

import type { ClassroomError } from "@/lib/classroom/types";
import { Button, ButtonLink, Card } from "@/components/ui";
import { useStrings } from "@/lib/i18n";

export interface ErrorStateProps {
  error: ClassroomError | null;
  onRetry: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const copy = useStrings().classroom;
  const isRefused = error?.code === "topic_not_allowed";
  const title = isRefused ? copy.errorRefusedTitle : copy.errorGenericTitle;
  /**
   * `error.message` is the API's own kid-safe copy, already in the lesson's language since task
   * 1.6 commit 3, so it is preferred over the generic line rather than translated again here.
   */
  const detail = isRefused ? copy.errorRefusedDetail : (error?.message ?? copy.errorGenericDetail);

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
      <Card padding="lg" className="flex max-w-md flex-col gap-4 text-center" role="alert">
        <h2 className="font-display text-xl font-bold text-text">{title}</h2>
        <p className="text-text-dim">{detail}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <ButtonLink href="/" variant="primary" className="flex-1">
            {copy.tryAnotherTopic}
          </ButtonLink>
          {!isRefused && (
            <Button variant="secondary" className="flex-1" onClick={onRetry}>
              {copy.tryAgain}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

/**
 * The door a deep link arrives at.
 *
 * Shown only when `hasGesture()` says this document has never been interacted with, which is a
 * property of the DOCUMENT rather than of the lesson — so it deliberately adds no member to
 * `ClassroomPhase`, where it would ripple through the reducer, the control bar and their tests.
 * Pressing it is the gesture, which is why it primes the voice before it starts anything.
 */
export function StartSlate({ onStart }: { onStart: () => void }) {
  const copy = useStrings().classroom;

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
      <Card padding="lg" className="flex max-w-md flex-col gap-4 text-center">
        <h2 className="font-display text-xl font-bold text-text">{copy.startClassTitle}</h2>
        <p className="text-text-dim">{copy.startClassDetail}</p>
        <Button variant="primary" onClick={onStart}>
          {copy.startClass}
        </Button>
      </Card>
    </div>
  );
}

export interface FinishedBannerProps {
  onReplay: () => void;
}

export function FinishedBanner({ onReplay }: FinishedBannerProps) {
  const copy = useStrings().classroom;

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display font-bold text-text">{copy.finishedTitle}</h2>
        <p className="text-sm text-text-dim">{copy.finishedText}</p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onReplay}>
          {copy.replay}
        </Button>
        <ButtonLink href="/" variant="primary" size="sm">
          {copy.newTopic}
        </ButtonLink>
      </div>
    </div>
  );
}
