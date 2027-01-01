import type { StyleThumbProps } from "./types";

/** interactive_3d_model — see `STYLE_CATALOG.interactive_3d_model.direction` for the look this stands for. */
export function Interactive3dModelThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="48" cy="30" r="16" fill="var(--accent-2)" opacity="0.8" />
      <ellipse
        cx="48"
        cy="30"
        rx="16"
        ry="6"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.2"
      />
      <path d="M20 16 a20 20 0 0 1 10 -8" fill="none" stroke="var(--accent-1)" stroke-width="1.8" />
      <path d="M30 4 l2 5 l-6 1 z" fill="var(--accent-1)" />
    </svg>
  );
}
