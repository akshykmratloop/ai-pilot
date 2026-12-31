import type { Metadata } from "next";
import { BlackboardStage } from "@/components/classroom/BlackboardStage";

export const metadata: Metadata = {
  title: "Skeleton capture",
  robots: { index: false, follow: false },
};

/** Build-time target for `pnpm bones`: the stage in its loading state, no lesson or API call. */
export default function BoneCapturePage() {
  return (
    <main className="min-h-0 flex-1 p-3 sm:p-4">
      <div className="grid h-full grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1">
        <div className="aspect-video lg:aspect-auto lg:min-h-0">
          <BlackboardStage slot={null} caption={null} paused={false} />
        </div>
      </div>
    </main>
  );
}
