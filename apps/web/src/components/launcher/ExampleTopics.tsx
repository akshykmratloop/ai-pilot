import { Chip } from "@/components/ui";
import { EXAMPLE_TOPICS } from "./constants";

export interface ExampleTopicsProps {
  onPick: (topic: string) => void;
}

/** Example questions; picking one fills the topic field and returns focus to it. */
export function ExampleTopics({ onPick }: ExampleTopicsProps) {
  return (
    <div className="flex flex-col gap-2">
      <p id="example-topics-label" className="text-sm font-semibold text-text-dim">
        Or try one of these
      </p>
      <ul aria-labelledby="example-topics-label" className="flex flex-wrap gap-2">
        {EXAMPLE_TOPICS.map((topic) => (
          <li key={topic}>
            <Chip onClick={() => onPick(topic)}>{topic}</Chip>
          </li>
        ))}
      </ul>
    </div>
  );
}
