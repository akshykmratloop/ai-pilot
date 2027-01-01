import type { StyleThumbProps } from "./types";

/** stop_motion — see `STYLE_CATALOG.stop_motion.direction` for the look this stands for. */
export function StopMotionThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="18" cy="44" r="5" fill="var(--chalk)" opacity="0.3" />
      <circle cx="36" cy="36" r="5" fill="var(--chalk)" opacity="0.5" />
      <circle cx="56" cy="26" r="5" fill="var(--chalk)" opacity="0.75" />
      <circle cx="76" cy="18" r="5" fill="var(--accent-1)" />
      <path d="M10 52 h76" stroke="var(--chalk-dim)" stroke-width="1.4" stroke-dasharray="4 4" />
    </svg>
  );
}
