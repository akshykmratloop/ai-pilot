"use client";

import type { ClassroomError } from "@/lib/classroom/types";
import { Button, ButtonLink, Card } from "@/components/ui";

export interface ErrorStateProps {
  error: ClassroomError | null;
  onRetry: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  const isRefused = error?.code === "topic_not_allowed";
  const title = isRefused ? "Aria can't teach that one" : "Oops, something went wrong";
  const detail = isRefused
    ? "Let's pick another topic!"
    : (error?.message ?? "Please try again in a moment.");

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
      <Card padding="lg" className="flex max-w-md flex-col gap-4 text-center" role="alert">
        <h2 className="font-display text-xl font-bold text-text">{title}</h2>
        <p className="text-text-dim">{detail}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <ButtonLink href="/" variant="primary" className="flex-1">
            Try another topic
          </ButtonLink>
          {!isRefused && (
            <Button variant="secondary" className="flex-1" onClick={onRetry}>
              Try again
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

export interface FinishedBannerProps {
  onReplay: () => void;
}

export function FinishedBanner({ onReplay }: FinishedBannerProps) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display font-bold text-text">Lesson complete!</h2>
        <p className="text-sm text-text-dim">
          Ask Aria anything, replay it, or learn something new.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onReplay}>
          Replay
        </Button>
        <ButtonLink href="/" variant="primary" size="sm">
          New topic
        </ButtonLink>
      </div>
    </div>
  );
}
