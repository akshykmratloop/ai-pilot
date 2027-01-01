"use client";

import { StepRail } from "@/components/classroom/StepRail";

/**
 * The step rail in its planning state, for `pnpm bones`.
 *
 * A thin client wrapper because `StepRail` takes an `onSelect` callback and functions cannot be
 * passed from a server component — and `page.tsx` has to stay a server component to export
 * `metadata`. The callback is never reached here: with no steps the rail renders only its skeleton.
 */
export function CaptureRail() {
  return (
    <StepRail
      steps={[]}
      visuals={{}}
      currentStep={0}
      langChip={null}
      onSelect={() => undefined}
      className="max-h-40 shrink-0 rounded-lg border bg-surface lg:max-h-32"
    />
  );
}
