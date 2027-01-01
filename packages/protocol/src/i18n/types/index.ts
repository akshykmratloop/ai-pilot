/**
 * Every string either app shows, typed.
 *
 * Why a typed catalog rather than a key→string map: `Record<LangCode, Catalog>` in `index.ts`
 * makes a missing Hindi translation a **compile** error. A map keyed by `string` would make it a
 * runtime `undefined` that renders as nothing, which is exactly the failure a Hindi student would
 * see and an English-reading developer would not.
 *
 * Interpolated strings are functions, not templates with placeholders, for the same reason: a
 * translation that forgets the number cannot type-check.
 *
 * **Address form, stated:** the student-facing chrome uses तुम at every level. The narration's
 * तुम/आप split by age is the model's job (`LANGUAGE_GUIDE`, task 1.6 commit 2); the chrome cannot
 * do it, because these strings are chosen per language and would otherwise have to be keyed on
 * `Level` as well. Level-aware copy belongs with the level theming of task 4.5.
 */
export * from "./launcher";
export * from "./classroom";
export * from "./shell";
export * from "./voice";
export * from "./api";
export * from "./catalog";
