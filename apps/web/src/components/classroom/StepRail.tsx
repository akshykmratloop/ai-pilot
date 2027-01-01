"use client";

import { LANGUAGES } from "@aipilot/protocol";
import { Skeleton } from "boneyard-js/react";
import type { StepRailProps } from "./types";
import { cx } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import { SpinnerIcon } from "@/components/ui";

/** Matches the real rows: a status dot and a title line, three times over. */
function StepRailFixture() {
  return (
    <div className="space-y-1 p-3">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex items-center gap-3 px-3 py-2">
          <div className="size-4 shrink-0 rounded-full bg-text-dim/25" />
          <div className="h-4 flex-1 rounded bg-text-dim/20" />
        </div>
      ))}
    </div>
  );
}

export function StepRail({
  steps,
  visuals,
  currentStep,
  langChip,
  onSelect,
  className,
}: StepRailProps) {
  const copy = useStrings().classroom;
  /**
   * The rail is empty between `plan_started` and the first `plan_step`. Since 1.4c streams the plan
   * a step at a time that window is visible, so it gets a skeleton rather than a collapsed nav.
   *
   * `ClassroomScreen` renders this component unconditionally for exactly this reason — it used to
   * gate on `lesson &&`, and `lesson` is null until the first step arrives, so the rail was *absent*
   * during planning and this state could only ever be reached by the bone-capture page.
   */
  if (steps.length === 0) {
    return (
      <nav aria-label={copy.stepRailLabel} className={cx("flex flex-col", className)}>
        <Skeleton
          name="step-rail"
          loading
          animate="shimmer"
          className="min-h-0 flex-1"
          fixture={<StepRailFixture />}
        >
          <div className="h-full w-full" />
        </Skeleton>
        <div role="status" className="sr-only">
          {copy.planningStatus}
        </div>
      </nav>
    );
  }

  return (
    <nav aria-label={copy.stepRailLabel} className={cx("flex flex-col", className)}>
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
                {/* Only below the join: these steps were taught in the previous language and
                    still carry its words and its picture. Without the chip the student sees
                    English steps in a class the header calls Hindi, with no way to know why. */}
                {langChip && step.index < langChip.fromStepIndex && (
                  <span className="ml-auto shrink-0 rounded-sm border border-border px-1 text-[0.625rem] text-text-dim">
                    {LANGUAGES[langChip.previousLang].nativeName}
                    <span className="sr-only">
                      {" "}
                      {copy.stepTaughtIn(LANGUAGES[langChip.previousLang].nativeName)}
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
