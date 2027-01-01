"use client";

import type { Level, StyleChoice } from "@aipilot/protocol";
import type { FormEvent, Ref } from "react";
import { ArrowRightIcon, Button, Card, SegmentedControl, TextField } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import { levelOptions, TOPIC_MAX_LENGTH, TOPIC_MIN_LENGTH } from "./constants";
import { ExampleTopics } from "./ExampleTopics";
import { StylePicker } from "@/components/style";
import { LanguagePicker } from "./LanguagePicker";

export interface TopicFormProps {
  topic: string;
  level: Level;
  style: StyleChoice;
  error: string | null;
  submitting: boolean;
  inputRef: Ref<HTMLInputElement>;
  onTopicChange: (topic: string) => void;
  onLevelChange: (level: Level) => void;
  onStyleChange: (style: StyleChoice) => void;
  onPickExample: (topic: string) => void;
  onSubmit: () => void;
}

const COUNTER_THRESHOLD = TOPIC_MAX_LENGTH - 40;

export function TopicForm({
  topic,
  level,
  style,
  error,
  submitting,
  inputRef,
  onTopicChange,
  onLevelChange,
  onStyleChange,
  onPickExample,
  onSubmit,
}: TopicFormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  const copy = useStrings().launcher;
  const counter = topic.length >= COUNTER_THRESHOLD ? `${topic.length}/${TOPIC_MAX_LENGTH}` : null;

  return (
    <Card as="section" padding="lg" aria-labelledby="topic-form-title">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <h2 id="topic-form-title" className="sr-only">
          {copy.formTitle}
        </h2>
        <LanguagePicker />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <TextField
            ref={inputRef}
            label={copy.topicLabel}
            name="topic"
            size="lg"
            value={topic}
            onChange={(event) => onTopicChange(event.target.value)}
            placeholder={copy.topicPlaceholder}
            hint={copy.topicHint(TOPIC_MIN_LENGTH, TOPIC_MAX_LENGTH)}
            error={error}
            maxLength={TOPIC_MAX_LENGTH}
            minLength={TOPIC_MIN_LENGTH}
            autoComplete="off"
            autoCapitalize="sentences"
            spellCheck
            enterKeyHint="go"
            trailing={counter}
            className="flex-1"
          />
          <Button
            type="submit"
            size="lg"
            loading={submitting}
            trailingIcon={<ArrowRightIcon />}
            className="w-full sm:mt-9 sm:w-auto"
          >
            {copy.startClass}
          </Button>
        </div>
        <SegmentedControl
          label={copy.levelLabel}
          options={levelOptions(copy)}
          value={level}
          onChange={onLevelChange}
        />
        <StylePicker value={style} onChange={onStyleChange} disabled={submitting} />
        <ExampleTopics onPick={onPickExample} />
      </form>
    </Card>
  );
}
