import type { LauncherStrings, Level } from "@aipilot/protocol";
import type { SegmentedOption } from "@/components/ui";

export const DEFAULT_LEVEL: Level = "primary";

/**
 * The four level choices, in the student's language.
 *
 * A function of the catalog rather than a constant, because both the label and the age range are
 * translated. The `Level` values are NOT: they are the protocol's enum and travel to the API.
 */
export function levelOptions(copy: LauncherStrings): readonly SegmentedOption<Level>[] {
  return [
    { value: "early", label: copy.levelEarly, description: copy.levelEarlyAges },
    { value: "primary", label: copy.levelPrimary, description: copy.levelPrimaryAges },
    { value: "middle", label: copy.levelMiddle, description: copy.levelMiddleAges },
    { value: "senior", label: copy.levelSenior, description: copy.levelSeniorAges },
  ];
}

export const TOPIC_MIN_LENGTH = 2;
export const TOPIC_MAX_LENGTH = 200;

/**
 * The single route (§3.11). The launcher hands off by adding search params to it rather than
 * navigating to another segment, so the board subtree is never torn down between screens.
 */
export const ROOM_PATH = "/";

/** Kept only for the deep-link redirect at `app/classroom/page.tsx`. */
export const CLASSROOM_PATH = "/classroom";
