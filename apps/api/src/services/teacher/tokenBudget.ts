import type { LangCode } from "@aipilot/protocol";

/**
 * Every model call's output ceiling, in one place, keyed by what the call is for.
 *
 * Before this file the seven ceilings were inline integer literals spread across seven modules,
 * so there was nothing for a per-language factor to multiply. That mattered because Hindi prose
 * costs more tokens than the same sentence in English, and a ceiling sized for English truncates
 * the Hindi answer rather than shortening it.
 */
export const TOKEN_CEILINGS = {
  moderation: 200,
  opener: 600,
  plannerReask: 600,
  planner: 4000,
  reducedPlan: 600,
  tutor: 1500,
  visual: 8000,
} as const;

export type TokenTier = keyof typeof TOKEN_CEILINGS;

/**
 * How much more room a language needs than English, per tier.
 *
 * **Every value is 1.0 and that is deliberate, not a placeholder to fill in later.** The
 * approved plan estimates Hindi at roughly 3× English for prose and 1.2–1.5× for scene text,
 * but those are estimates, and the task that measures them with the provider's own
 * `count_tokens` has not run. Shipping an estimate as a constant would make a guess look like a
 * measurement to everyone who reads it afterwards.
 *
 * Sizing this wrong is visible rather than silent: a ceiling that is too small ends the response
 * with `stop_reason: "max_tokens"`, which the Anthropic mapper already turns into
 * `ModelUsage.truncated`. So the honest default is parity plus an observable failure, and the
 * numbers change when there is something to put in them.
 */
const LANG_FACTORS: Record<LangCode, Record<TokenTier, number>> = {
  en: {
    moderation: 1,
    opener: 1,
    plannerReask: 1,
    planner: 1,
    reducedPlan: 1,
    tutor: 1,
    visual: 1,
  },
  hi: {
    moderation: 1,
    opener: 1,
    plannerReask: 1,
    planner: 1,
    reducedPlan: 1,
    tutor: 1,
    visual: 1,
  },
};

/** The output ceiling for one call, in one language. Rounded up: a fractional token is a token. */
export function tokenBudget(tier: TokenTier, lang: LangCode): number {
  return Math.ceil(TOKEN_CEILINGS[tier] * LANG_FACTORS[lang][tier]);
}
