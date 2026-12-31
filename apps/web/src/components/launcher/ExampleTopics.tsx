"use client";

import { Chip } from "@/components/ui";
import { useStrings } from "@/lib/i18n";

export interface ExampleTopicsProps {
  onPick: (topic: string) => void;
}

/** Example questions; picking one fills the topic field and returns focus to it. */
export function ExampleTopics({ onPick }: ExampleTopicsProps) {
  const copy = useStrings().launcher;

  return (
    <div className="flex flex-col gap-2">
      <p id="example-topics-label" className="text-sm font-semibold text-text-dim">
        {copy.examplesLabel}
      </p>
      <ul aria-labelledby="example-topics-label" className="flex flex-wrap gap-2">
        {copy.examples.map((topic) => (
          <li key={topic}>
            <Chip onClick={() => onPick(topic)}>{topic}</Chip>
          </li>
        ))}
      </ul>
    </div>
  );
}
