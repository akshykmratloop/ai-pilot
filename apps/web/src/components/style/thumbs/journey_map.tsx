import type { StyleThumbProps } from "./types";

/** journey_map — see `STYLE_CATALOG.journey_map.direction` for the look this stands for. */
export function JourneyMapThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path
        d="M10 42 q16 -22 30 -8 q14 14 26 -12"
        fill="none"
        stroke="var(--chalk-dim)"
        stroke-width="1.6"
      />
      <circle cx="10" cy="42" r="4" fill="var(--accent-3)" />
      <circle cx="40" cy="34" r="4" fill="var(--accent-1)" />
      <circle cx="66" cy="22" r="4" fill="var(--accent-4)" />
      <path d="M74 20 h12" stroke="var(--chalk)" stroke-width="1.4" stroke-dasharray="3 3" />
    </svg>
  );
}
