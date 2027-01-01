"use client";

import type { Level, StyleChoice } from "@aipilot/protocol";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { forgetLesson } from "@/lib/classroom/resume";
import { useLang, useStrings } from "@/lib/i18n";
import { primeSpeech } from "@/lib/voice/audioUnlock";
import { buildClassroomHref } from "./classroomHref";
import { DEFAULT_LEVEL } from "./constants";
import { HeroBoard } from "./HeroBoard";
import { HowItWorks } from "./HowItWorks";
import { TopicForm } from "./TopicForm";
import { TrustLine } from "./TrustLine";
import { validateTopic } from "./validateTopic";

/** The `/` screen body: hero board, topic form, how-it-works and the trust line. */
export function TopicLauncher() {
  const router = useRouter();
  const copy = useStrings().launcher;
  const lang = useLang();
  const inputRef = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<Level>(DEFAULT_LEVEL);
  // "auto" is the default because E2 is the headline: the AI picks the best style per step
  // unless the student overrides it.
  const [style, setStyle] = useState<StyleChoice>("auto");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleTopicChange(next: string) {
    setTopic(next);
    // Once a mistake has been shown, re-check live so the message clears as soon as it's fixed.
    if (error !== null) {
      const check = validateTopic(next, level, copy);
      setError(check.ok ? null : check.message);
    }
  }

  function handlePickExample(example: string) {
    setTopic(example);
    setError(null);
    inputRef.current?.focus();
  }

  function handleSubmit() {
    const check = validateTopic(topic, level, copy);
    if (!check.ok) {
      setError(check.message);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setSubmitting(true);
    /*
     * Pressing Start class means a NEW class, even for the topic that is still open (K8).
     *
     * Resume covers the cases where the student did not choose anything — a reload, an API
     * restart, a deep link — and this is the one place where they did. Without it, re-picking
     * the same topic would quietly drop them back into the old class for up to the lesson TTL,
     * and a student who pressed Start has said what they want. The style picked here is
     * deliberately not part of the resume match, so clearing the key is what makes a different
     * style take effect.
     */
    forgetLesson();
    // Spend this click's activation on silence, here, where it is fresh. The classroom is reached
    // by a same-document soft navigation, so the permission carries — but the first sentence must
    // not be the one that discovers whether it did.
    primeSpeech();
    router.push(buildClassroomHref(check.topic, check.level, lang, style));
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:gap-8 lg:py-8">
      <HeroBoard />
      <TopicForm
        topic={topic}
        level={level}
        error={error}
        submitting={submitting}
        inputRef={inputRef}
        onTopicChange={handleTopicChange}
        style={style}
        onLevelChange={setLevel}
        onStyleChange={setStyle}
        onPickExample={handlePickExample}
        onSubmit={handleSubmit}
      />
      <HowItWorks />
      <TrustLine />
    </div>
  );
}
