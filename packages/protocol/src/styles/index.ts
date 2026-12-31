import { z } from "zod";
import { ANIMATION_STYLES } from "./group-animation";
import { BONUS_STYLES } from "./group-bonus";
import { DATA_STYLES } from "./group-data";
import { DIAGRAM_STYLES } from "./group-diagram";
import { ILLUSTRATION_STYLES } from "./group-illustration";
import { INTERACTIVE_STYLES } from "./group-interactive";
import { REALISTIC_STYLES } from "./group-realistic";
import type { StyleGroup, StyleRecord } from "./types";

export * from "./types";

/** Declaration order is the owner's order, and the picker shows them in it. */
const ALL: readonly StyleRecord[] = [
  ...ILLUSTRATION_STYLES,
  ...ANIMATION_STYLES,
  ...DIAGRAM_STYLES,
  ...DATA_STYLES,
  ...INTERACTIVE_STYLES,
  ...REALISTIC_STYLES,
  ...BONUS_STYLES,
];

export const STYLE_IDS = ALL.map((style) => style.id) as readonly string[];

export const STYLE_CATALOG: Readonly<Record<string, StyleRecord>> = Object.freeze(
  Object.fromEntries(ALL.map((style) => [style.id, style])),
);

export const StyleIdSchema = z.enum(STYLE_IDS as [string, ...string[]]);
export type StyleId = string;

/** "auto" hands the choice to the planner, per topic and per step (E2, E3). */
export const StyleChoiceSchema = z.union([z.literal("auto"), StyleIdSchema]);
export type StyleChoice = z.infer<typeof StyleChoiceSchema>;

export function stylesInGroup(group: StyleGroup): readonly StyleRecord[] {
  return ALL.filter((style) => style.group === group);
}

/**
 * What the planner is told when the student chose "auto". Deliberately only three fields:
 * the full catalog would be thousands of tokens on a path where latency is the whole point.
 */
export function styleHintsForPlanner(): string {
  return ALL.map((style) => `${style.id} (${style.group}): ${style.bestFor.join(", ")}`).join("\n");
}

/** Every style a browser cannot honestly deliver, for the picker's truthfulness check (E5). */
export function stylesNeedingANote(): readonly StyleRecord[] {
  return ALL.filter((style) => style.honesty !== "true");
}
