"use client";

import type { StepRailProps } from "./types";
import { cx } from "@/components/ui";
import { SpinnerIcon } from "@/components/ui";

export function StepRail({ steps, visuals, currentStep, onSelect, className }: StepRailProps) {
  return (
    <nav
      aria-label="Lesson steps"
      className={cx("flex flex-col border-r border-border", className)}
    >
      <ol className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1 p-3">
        {steps.map((step) => {
          const isCurrent = step.index === currentStep;
          const visual = visuals[step.index];
          const isReady = visual?.state === "ready";
          const isFailed = visual?.state === "failed";
          const isPending = visual?.state === "pending";

          return (
            <li key={step.index}>
              <button
                type="button"
                onClick={() => onSelect(step.index)}
                aria-current={isCurrent ? "step" : undefined}
                className={cx(
                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors",
                  "focus:outline-none focus:ring-2 focus:ring-ring",
                  isCurrent
                    ? "bg-surface-2 text-text"
                    : "text-text-dim hover:bg-surface-2 hover:text-text",
                )}
              >
                <div className="flex items-center justify-center w-6 h-6 flex-shrink-0">
                  {isPending && <SpinnerIcon className="w-4 h-4 animate-spin" />}
                  {isReady && (
                    <div className="size-4 rounded-full bg-brand flex items-center justify-center">
                      <div className="size-2 rounded-full bg-brand-contrast" />
                    </div>
                  )}
                  {isFailed && (
                    <div className="size-4 rounded-full bg-text-dim/40 flex items-center justify-center">
                      <span className="text-xs text-text-dim" aria-hidden="true">
                        −
                      </span>
                    </div>
                  )}
                </div>
                <span className="text-sm font-semibold truncate">{step.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
