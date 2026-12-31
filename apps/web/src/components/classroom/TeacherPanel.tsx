"use client";

import { Card } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import { AriaAvatar } from "./AriaAvatar";
import type { TeacherPanelProps } from "./types";

export function TeacherPanel({
  mood,
  speech,
  stepTitle,
  isPlanning,
  className,
}: TeacherPanelProps) {
  const copy = useStrings().classroom;
  const captionText = isPlanning ? copy.teacherPlanning : speech || copy.teacherReady;

  return (
    <Card tone="board" padding="md" className={`flex flex-col gap-3 ${className || ""}`}>
      <div className="flex gap-3">
        <AriaAvatar mood={mood} size={64} className="shrink-0" />
        <div className="flex flex-1 flex-col justify-center min-w-0">
          <h2 className="font-display text-lg font-bold text-chalk">{copy.teacherName}</h2>
          {stepTitle && <p className="truncate text-sm text-chalk-dim">{stepTitle}</p>}
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="false"
        className="flex flex-1 min-h-0 max-h-24 flex-col overflow-y-auto overscroll-contain rounded-sm bg-board/50 p-2"
      >
        <p className="text-sm text-chalk leading-relaxed">{captionText}</p>
      </div>
    </Card>
  );
}
