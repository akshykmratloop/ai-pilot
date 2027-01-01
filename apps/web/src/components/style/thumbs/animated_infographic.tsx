import type { StyleThumbProps } from "./types";

/** animated_infographic — see `STYLE_CATALOG.animated_infographic.direction` for the look this stands for. */
export function AnimatedInfographicThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M12 50 h74" stroke="var(--chalk-dim)" stroke-width="1.4" />
      <rect x="20" y="34" width="12" height="16" fill="var(--accent-2)" opacity="0.6" />
      <rect x="38" y="26" width="12" height="24" fill="var(--accent-2)" opacity="0.8" />
      <rect x="56" y="16" width="12" height="34" fill="var(--accent-2)" />
      <path d="M18 40 l22 -10 l20 -12" fill="none" stroke="var(--accent-1)" stroke-width="1.8" />
      <path d="M60 18 l8 -4 l0 8 z" fill="var(--accent-1)" />
    </svg>
  );
}
