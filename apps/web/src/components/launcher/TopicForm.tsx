"use client";

import type { Level } from "@aipilot/protocol";
import type { FormEvent, Ref } from "react";
import { ArrowRightIcon, Button, Card, SegmentedControl, TextField } from "@/components/ui";
import { LEVEL_OPTIONS, TOPIC_MAX_LENGTH, TOPIC_MIN_LENGTH } from "./constants";
import { ExampleTopics } from "./ExampleTopics";

export interface TopicFormProps {
  topic: string;
  level: Level;
  error: string | null;
  submitting: boolean;
  inputRef: Ref<HTMLInputElement>;
  onTopicChange: (topic: string) => void;
  onLevelChange: (level: Level) => void;
  onPickExample: (topic: string) => void;
  onSubmit: () => void;
}

const COUNTER_THRESHOLD = TOPIC_MAX_LENGTH - 40;

export function TopicForm({
  topic,
  level,
  error,
  submitting,
  inputRef,
  onTopicChange,
  onLevelChange,
  onPickExample,
  onSubmit,
}: TopicFormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  const counter = topic.length >= COUNTER_THRESHOLD ? `${topic.length}/${TOPIC_MAX_LENGTH}` : null;

  return (
    <Card as="section" padding="lg" aria-labelledby="topic-form-title">
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <h2 id="topic-form-title" className="sr-only">
          Start a class
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <TextField
            ref={inputRef}
            label="What do you want to learn?"
            name="topic"
            size="lg"
            value={topic}
            onChange={(event) => onTopicChange(event.target.value)}
            placeholder="e.g. Why is the sky blue?"
            hint={`${TOPIC_MIN_LENGTH}–${TOPIC_MAX_LENGTH} characters. Ask it the way you'd ask a teacher.`}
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
            Start class
          </Button>
        </div>
        <SegmentedControl
          label="Who's learning?"
          options={LEVEL_OPTIONS}
          value={level}
          onChange={onLevelChange}
        />
        <ExampleTopics onPick={onPickExample} />
      </form>
    </Card>
  );
}
