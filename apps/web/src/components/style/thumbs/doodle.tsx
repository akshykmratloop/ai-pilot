import type { StyleThumbProps } from "./types";

/** doodle — see `STYLE_CATALOG.doodle.direction` for the look this stands for. */
export function DoodleThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path
        d="M12 38 q8 -18 16 -4 q8 14 16 -2 q8 -16 16 2 q8 18 16 -6"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="2"
        stroke-linecap="round"
      />
      <circle cx="26" cy="17" r="3.5" fill="var(--accent-3)" />
      <circle cx="70" cy="19" r="2.5" fill="var(--accent-1)" />
      <path
        d="M56 46 l5 5 l9 -11"
        fill="none"
        stroke="var(--accent-4)"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}
