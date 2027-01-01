import type { StyleThumbProps } from "./types";

/** motion_graphics — see `STYLE_CATALOG.motion_graphics.direction` for the look this stands for. */
export function MotionGraphicsThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle
        cx="48"
        cy="30"
        r="18"
        fill="none"
        stroke="var(--accent-2)"
        stroke-width="3"
        stroke-dasharray="28 12"
      />
      <circle
        cx="48"
        cy="30"
        r="11"
        fill="none"
        stroke="var(--accent-1)"
        stroke-width="3"
        stroke-dasharray="16 10"
      />
      <circle cx="48" cy="30" r="4" fill="var(--accent-4)" />
    </svg>
  );
}
