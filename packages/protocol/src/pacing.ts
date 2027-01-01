import { LANG_CODES, type LangCode } from "./language";
import { LEVELS, type Level } from "./lesson";

/**
 * How fast Aria speaks, how long she pauses, and how much she may say — per level, per language.
 *
 * Requirements D1 and D3: the rate adapts to age and language, because "each one will get the
 * immersive experience" means a six-year-old and a seventeen-year-old are not read to at the same
 * speed. Before this table nothing varied by level at all: every prompt gave `early` the same
 * "2 to 5 sentences, about 25 to 80 words" as `senior`, and no rate was ever set on an utterance.
 *
 * **None of these values has been heard on a real voice.** The approved plan says so itself, and
 * the Phase-1a listening check (K12) is what validates them. They are deliberately data rather
 * than logic so that check can change them without touching code.
 */

/**
 * The speed control's rungs.
 *
 * Part 4's amendment gives the downward stepping (`1.0 -> 0.85 -> 0.7`, floor `0.7`) and replaced
 * the superseded `0.75`. It says nothing about the upward rung, so §3.8's `1.25` stands: Part 1's
 * D4 asks for "'Slower' / 'faster'" in the owner's own words, and a control that can only slow
 * down does not answer it.
 */
export const SPEED_FACTORS = [0.7, 0.85, 1.0, 1.25] as const;
export type SpeedFactor = (typeof SPEED_FACTORS)[number];

/** The rate a voice is asked for, expressed the way each language can actually express it. */
export type RateSpec =
  /** English: an absolute words-per-minute target, divided by the voice's own pace. */
  | { readonly kind: "wpm"; readonly wpmTarget: number }
  /**
   * Hindi: a fraction of the voice's native pace.
   *
   * A band, not a number, because the value is UNMEASURED — `midRate` takes the midpoint as the
   * honest starting point and task 2.10c's per-voice calibration is what moves within it. Choosing
   * an end of the band by hand would be a guess wearing the clothes of a decision.
   */
  | { readonly kind: "fraction"; readonly band: readonly [number, number] };

export interface LangPacing {
  readonly rate: RateSpec;
  /** Sentences per step the prompt asks for. */
  readonly sentenceCap: number;
  /** Sentences per step the prompt forbids going beyond. */
  readonly hardCap: number;
  readonly stepWords: readonly [number, number];
  /** Pause between two ordinary sentences. */
  readonly gapMs: number;
  /** Pause after a sentence that asked the student something. */
  readonly thinkMs: number;
  /** New terms a single step may introduce. */
  readonly newTerms: number;
  /** Reading time per word when narration is shown rather than spoken. */
  readonly fallbackMsPerWord: number;
}

/**
 * Indexed `[level][lang]`, with every field at the leaf.
 *
 * `gapMs`, `thinkMs`, `newTerms` and `fallbackMsPerWord` happen to match across the two languages
 * at each level today and are still written twice rather than hoisted. That follows §3.8's shape,
 * and it keeps per-language tuning open — Devanagari may well want a longer gap once the listening
 * check has been done. No test asserts they are equal, deliberately.
 *
 * The plain `Record<...>` annotation on an object literal is this repo's exhaustiveness pattern
 * (`language.ts`, `i18n/index.ts`, `prompts/shared.ts`): it is what makes a missing entry a
 * compile error rather than an undefined at runtime.
 */
export const PACING: Record<Level, Record<LangCode, LangPacing>> = {
  early: {
    en: {
      rate: { kind: "wpm", wpmTarget: 112 },
      sentenceCap: 8,
      hardCap: 10,
      stepWords: [25, 40],
      gapMs: 600,
      thinkMs: 4000,
      newTerms: 1,
      fallbackMsPerWord: 700,
    },
    hi: {
      rate: { kind: "fraction", band: [0.8, 0.89] },
      sentenceCap: 7,
      hardCap: 9,
      stepWords: [20, 34],
      gapMs: 600,
      thinkMs: 4000,
      newTerms: 1,
      fallbackMsPerWord: 700,
    },
  },
  primary: {
    en: {
      rate: { kind: "wpm", wpmTarget: 128 },
      sentenceCap: 12,
      hardCap: 15,
      stepWords: [35, 60],
      gapMs: 520,
      thinkMs: 3000,
      newTerms: 2,
      fallbackMsPerWord: 500,
    },
    hi: {
      rate: { kind: "fraction", band: [0.89, 0.96] },
      sentenceCap: 10,
      hardCap: 13,
      stepWords: [28, 48],
      gapMs: 520,
      thinkMs: 3000,
      newTerms: 2,
      fallbackMsPerWord: 500,
    },
  },
  middle: {
    en: {
      rate: { kind: "wpm", wpmTarget: 142 },
      sentenceCap: 16,
      hardCap: 20,
      stepWords: [45, 80],
      gapMs: 450,
      thinkMs: 3000,
      newTerms: 3,
      fallbackMsPerWord: 400,
    },
    hi: {
      rate: { kind: "fraction", band: [0.96, 1.02] },
      sentenceCap: 13,
      hardCap: 16,
      stepWords: [36, 64],
      gapMs: 450,
      thinkMs: 3000,
      newTerms: 3,
      fallbackMsPerWord: 400,
    },
  },
  senior: {
    en: {
      rate: { kind: "wpm", wpmTarget: 152 },
      sentenceCap: 20,
      hardCap: 25,
      stepWords: [60, 95],
      gapMs: 400,
      thinkMs: 3000,
      newTerms: 4,
      fallbackMsPerWord: 330,
    },
    hi: {
      rate: { kind: "fraction", band: [1.0, 1.09] },
      sentenceCap: 16,
      hardCap: 20,
      stepWords: [48, 76],
      gapMs: 400,
      thinkMs: 3000,
      newTerms: 4,
      fallbackMsPerWord: 330,
    },
  },
};

/** The narrowest and widest rate the Web Speech API is willing to be asked for. */
export const MIN_RATE = 0.5;
export const MAX_RATE = 1.5;

/**
 * What a browser voice is assumed to read at when `rate` is 1.
 *
 * Used only by the `wpm` branch, so it is a single constant rather than a per-language record with
 * an entry Hindi would never read — a fraction is already relative to the voice's own pace. Task
 * 2.10c replaces it with a measured per-voice average; until then it is an assumption and is
 * labelled as one.
 */
export const DEFAULT_NATIVE_WPM = 160;

/** The single rate a band resolves to. See `RateSpec`'s `fraction` branch for why it is the midpoint. */
export function midRate(band: readonly [number, number]): number {
  return (band[0] + band[1]) / 2;
}

export interface Tempo {
  /** The rate to hand the synthesiser, clamped to what it accepts. */
  readonly rate: number;
  /** The rate that was actually wanted, before clamping. Equal to `rate` unless a bound bound it. */
  readonly target: number;
  /** Pause between two ordinary sentences, already compensated and scaled by the speed factor. */
  readonly gapMs: number;
  /** Pause after a question, same treatment. */
  readonly thinkMs: number;
  /** Reading time per word when the narration is shown rather than spoken. */
  readonly msPerWord: number;
}

/**
 * Everything the narration sequencer needs for one step, from one call.
 *
 * One entry point rather than a rate function and a gap function, because the gap depends on
 * whether the rate was clamped and a caller who computed them separately could silently skip the
 * compensation.
 *
 * **Deviation from §3.8's arithmetic, stated.** The plan writes the rate-floor rule as
 * "the remaining slowdown is made up with longer gaps (`gapMs x targetRate/0.5`)". With a target
 * below 0.5 that multiplier is less than 1, which makes the gap SHORTER — the opposite of the
 * "longer gaps" the same sentence asks for, and the opposite of what compensating for speech that
 * could not slow down enough requires. The correct factor is `clampedRate / targetRate`, which is
 * `0.5 / targetRate` at the floor (greater than 1, so longer), `1.5 / targetRate` at the ceiling
 * (less than 1, so shorter, which §3.8 does not mention but is the same rule), and exactly 1 when
 * nothing was clamped. One expression, no branch. This is the same class of arithmetic slip Part 4
 * itself corrected for the barge-in chain ("the floor is 310 ms, not 270").
 */
export function tempo(
  level: Level,
  lang: LangCode,
  speedFactor: SpeedFactor,
  nativeWpm: number = DEFAULT_NATIVE_WPM,
): Tempo {
  const pacing = PACING[level][lang];
  const spec = pacing.rate;
  const target =
    spec.kind === "wpm"
      ? (spec.wpmTarget * speedFactor) / nativeWpm
      : midRate(spec.band) * speedFactor;
  const rate = Math.min(Math.max(target, MIN_RATE), MAX_RATE);

  // Pauses scale inversely with the speed factor — asking for slower speech asks for a slower
  // lesson, not the same silences around slower words (Part 4: "every pause scales by 1/speedFactor").
  const compensation = rate / target / speedFactor;
  return {
    rate,
    target,
    gapMs: Math.round(pacing.gapMs * compensation),
    thinkMs: Math.round(pacing.thinkMs * compensation),
    msPerWord: pacing.fallbackMsPerWord,
  };
}

/** Steps one rung slower, stopping at the floor. `SPEED_FACTORS` is ordered, so this is its index. */
export function slower(factor: SpeedFactor): SpeedFactor {
  const at = SPEED_FACTORS.indexOf(factor);
  return SPEED_FACTORS[Math.max(0, at - 1)] ?? factor;
}

/** Steps one rung faster, stopping at the ceiling. */
export function faster(factor: SpeedFactor): SpeedFactor {
  const at = SPEED_FACTORS.indexOf(factor);
  return SPEED_FACTORS[Math.min(SPEED_FACTORS.length - 1, at + 1)] ?? factor;
}

/** Every level and language, for tests and for iterating the table. */
export const PACING_KEYS: ReadonlyArray<readonly [Level, LangCode]> = LEVELS.flatMap((level) =>
  LANG_CODES.map((lang) => [level, lang] as const),
);
