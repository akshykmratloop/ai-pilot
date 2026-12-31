import type { Level } from "@aipilot/protocol";
import type { SegmentedOption } from "@/components/ui";

export const DEFAULT_LEVEL: Level = "primary";

export const LEVEL_OPTIONS: readonly SegmentedOption<Level>[] = [
  { value: "early", label: "Little learner", description: "Ages 5–7" },
  { value: "primary", label: "Primary", description: "Ages 8–11" },
  { value: "middle", label: "Middle school", description: "Ages 12–14" },
  { value: "senior", label: "High school", description: "Ages 15+" },
];

export const EXAMPLE_TOPICS: readonly string[] = [
  "How do plants make food?",
  "Why do we have seasons?",
  "How does a black hole bend light?",
  "What is a fraction?",
  "How does the heart pump blood?",
  "How do magnets work?",
];

export const TOPIC_MIN_LENGTH = 2;
export const TOPIC_MAX_LENGTH = 200;

/** Route the launcher hands off to. A path inside this app, not an external URL. */
export const CLASSROOM_PATH = "/classroom";
