import type { Metadata } from "next";
import { BlackboardStage } from "@/components/classroom/BlackboardStage";
import { CaptureRail } from "./CaptureRail";

export const metadata: Metadata = {
  title: "Skeleton capture",
  robots: { index: false, follow: false },
};

/**
 * Build-time target for `pnpm bones`: every skeleton state at once, with no lesson and no API call.
 *
 * The layout mirrors the classroom's so the captured bones match the real boxes — the stage on the
 * left, the step rail on the right. `steps={[]}` is the rail's real planning state, which the live
 * classroom reaches between `plan_started` and the first `plan_step`.
 */
export default function BoneCapturePage() {
  return (
    <main className="min-h-0 flex-1 p-3 sm:p-4">
      <div className="grid h-full grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
        <div className="aspect-video lg:aspect-auto lg:min-h-0">
          {/* No lesson here at all: this route exists to capture the skeleton, so the scene
              path's inputs are the neutral ones and no frame is ever asked to draw. */}
          <BlackboardStage
            slot={null}
            caption={null}
            paused={false}
            level="primary"
            lang="en"
            lessonId={null}
          />
        </div>
        <CaptureRail />
      </div>
    </main>
  );
}
