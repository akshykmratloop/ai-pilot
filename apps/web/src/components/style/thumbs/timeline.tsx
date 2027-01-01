import type { StyleThumbProps } from "./types";

/** timeline — see `STYLE_CATALOG.timeline.direction` for the look this stands for. */
export function TimelineThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M8 30 h80" stroke="var(--chalk)" stroke-width="1.8" />
      <circle cx="20" cy="30" r="4" fill="var(--accent-1)" />
      <circle cx="44" cy="30" r="4" fill="var(--accent-2)" />
      <circle cx="68" cy="30" r="4" fill="var(--accent-3)" />
      <rect x="14" y="38" width="14" height="4" rx="2" fill="var(--chalk-dim)" />
      <rect x="38" y="18" width="14" height="4" rx="2" fill="var(--chalk-dim)" />
      <rect x="62" y="38" width="16" height="4" rx="2" fill="var(--chalk-dim)" />
    </svg>
  );
}
