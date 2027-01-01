import { z } from "zod";
import { ANIMATION_STYLES } from "./group-animation";
import { BONUS_STYLES } from "./group-bonus";
import { DATA_STYLES } from "./group-data";
import { DIAGRAM_STYLES } from "./group-diagram";
import { ILLUSTRATION_STYLES } from "./group-illustration";
import { INTERACTIVE_STYLES } from "./group-interactive";
import { REALISTIC_STYLES } from "./group-realistic";
import { STYLE_IDS, type StyleGroup, type StyleId, type StyleRecord } from "./types";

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

/**
 * Keyed by the id union, not by `string`.
 *
 * What this does NOT fix: reading a missing key. `noUncheckedIndexedAccess` is on in
 * `tsconfig.base.json`, so `STYLE_CATALOG[x]` was already `StyleRecord | undefined` under
 * `Record<string, …>` too — which is why every call site here writes `?.`. The win is at the
 * other end: with `string` as the key type, `STYLE_CATALOG[someUnrelatedString]` compiles and
 * silently yields `undefined`; with the union it is a compile error at the call site, which is
 * where a typo in an id actually happens.
 *
 * The cast is needed because `Object.fromEntries` returns an index signature. It is the reason
 * a MISSING style is not a compile error here, and the reason `styles.test.ts`'s drift test
 * compares these keys against `STYLE_IDS` at runtime.
 */
export const STYLE_CATALOG: Readonly<Record<StyleId, StyleRecord>> = Object.freeze(
  Object.fromEntries(ALL.map((style) => [style.id, style])),
) as Readonly<Record<StyleId, StyleRecord>>;

export const StyleIdSchema = z.enum(STYLE_IDS);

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

/**
 * Every style that HAS a note — eleven, not the seven `stylesNeedingANote()` returns.
 *
 * E5 asks that "every `honesty !== "true"` and every `note` be surfaced in the picker", which is
 * two conditions. Four records are honest (`comic_strip`, `anim_3d`, `kinetic_typography`,
 * `hybrid_storytelling`) and still carry a real caveat — "panels and captions, not drawn
 * characters", "primitives, no rigs". A picker built on `stylesNeedingANote()` alone shows the
 * honesty badge and silently drops those four caveats, which is the half of E5 that is about
 * what the student is told rather than about what we admit.
 */
export function stylesWithANote(): readonly StyleRecord[] {
  return ALL.filter((style) => style.note !== undefined);
}
