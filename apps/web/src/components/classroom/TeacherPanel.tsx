"use client";

import { LANGUAGES } from "@aipilot/protocol";
import { Card } from "@/components/ui";
import { useLang, useStrings } from "@/lib/i18n";
import { AriaAvatar } from "./AriaAvatar";
import { CaptionWords } from "./CaptionWords";
import type { TeacherPanelProps } from "./types";

export function TeacherPanel({
  mood,
  caption,
  stepTitle,
  isPlanning,
  voiceMissing,
  className,
}: TeacherPanelProps) {
  const strings = useStrings();
  const copy = strings.classroom;
  const lang = useLang();
  const spoken =
    caption && caption.activeSentence >= 0 ? caption.sentences[caption.activeSentence] : undefined;
  const captionText = isPlanning ? copy.teacherPlanning : (spoken ?? copy.teacherReady);

  return (
    <Card tone="board" padding="md" className={`flex flex-col gap-3 ${className || ""}`}>
      <div className="flex gap-3">
        <AriaAvatar mood={mood} size={64} className="shrink-0" />
        <div className="flex flex-1 flex-col justify-center min-w-0">
          <h2 className="font-display text-lg font-bold text-chalk">{copy.teacherName}</h2>
          {stepTitle && <p className="truncate text-sm text-chalk-dim">{stepTitle}</p>}
        </div>
      </div>

      {/* Two nodes for one caption, which is what lets the word move without re-announcing it.
          The announced half carries the whole sentence and is replaced once per sentence, so a
          screen reader hears each sentence exactly once; `aria-atomic` is now `true` because the
          content is one sentence rather than a paragraph that grows. The visible half is
          `aria-hidden`, so the moving highlight is decoration by construction. There is still
          exactly one `role="status"` in this panel — the rule the note below states. */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {captionText}
      </div>
      <div
        aria-hidden="true"
        className="flex flex-1 min-h-0 max-h-24 flex-col overflow-y-auto overscroll-contain rounded-sm bg-board/50 p-2"
      >
        <p className="text-sm text-chalk leading-relaxed">
          {spoken && !isPlanning ? (
            <CaptionWords
              sentence={spoken}
              activeWord={caption?.activeWord ?? null}
              emphasis={caption?.emphasis}
            />
          ) : (
            captionText
          )}
        </p>
      </div>

      {/* The notice sits under the caption because that is where a student looks when no sound
          comes. It carries `aria-live` but deliberately NOT `role="status"`: the caption above
          already owns that role in this panel, and two status regions announce over each other. */}
      {voiceMissing && (
        <p
          aria-live="polite"
          className="shrink-0 rounded-sm border border-chalk-dim/30 px-2 py-1 text-xs text-chalk-dim"
        >
          {strings.voice.noVoiceForLanguage(LANGUAGES[lang].nativeName)}
        </p>
      )}
    </Card>
  );
}
