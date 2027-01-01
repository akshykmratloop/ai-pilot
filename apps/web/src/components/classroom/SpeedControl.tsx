"use client";

import { SPEED_FACTORS, type SpeedFactor } from "@aipilot/protocol";
import { useStrings } from "@/lib/i18n";

export interface SpeedControlProps {
  speed: SpeedFactor;
  onSlower: () => void;
  onFaster: () => void;
}

const FLOOR = SPEED_FACTORS[0];
const CEILING = SPEED_FACTORS[SPEED_FACTORS.length - 1];

/**
 * `[− 1.0× +]` in the classroom header (requirement D4).
 *
 * One rung per press, and the rungs stop: a child who keeps pressing "slower" must not wrap round
 * to the fastest setting. The label is the factor rather than a word, because "slow" means nothing
 * next to a level that is already slower for a six-year-old than for a teenager — this multiplies
 * whatever pace their level asked for.
 *
 * What a press does is split, and honestly so: every pause lengthens at once, while the new rate is
 * heard from the NEXT sentence, because Web Speech cannot change an utterance once it is speaking.
 * Restarting the sentence instead would repeat words the student had already heard.
 */
export function SpeedControl({ speed, onSlower, onFaster }: SpeedControlProps) {
  const copy = useStrings().classroom;
  // `String(1)` is "1", not "1.00": the factors are exact table values, so they print themselves.
  const shown = `${speed}×`;

  return (
    <div
      role="group"
      aria-label={copy.speedLabel(shown)}
      className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5"
    >
      <button
        type="button"
        aria-label={copy.speakSlower}
        disabled={speed === FLOOR}
        onClick={onSlower}
        className="rounded-sm px-2 py-1 text-xs font-medium text-text-dim transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-default disabled:opacity-40"
      >
        −
      </button>
      <span aria-hidden="true" className="min-w-10 text-center text-xs font-medium text-text">
        {shown}
      </span>
      <button
        type="button"
        aria-label={copy.speakFaster}
        disabled={speed === CEILING}
        onClick={onFaster}
        className="rounded-sm px-2 py-1 text-xs font-medium text-text-dim transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-default disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
