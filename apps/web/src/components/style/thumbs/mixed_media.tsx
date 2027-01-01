import type { StyleThumbProps } from "./types";

/** mixed_media — see `STYLE_CATALOG.mixed_media.direction` for the look this stands for. */
export function MixedMediaThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M10 14 l30 -4 l-2 20 l-28 2 z" fill="var(--accent-1)" opacity="0.8" />
      <path d="M44 20 l34 -6 l4 22 l-36 4 z" fill="var(--accent-2)" opacity="0.7" />
      <path d="M16 38 l30 2 l-4 14 l-28 -2 z" fill="var(--accent-4)" opacity="0.7" />
      <path d="M52 42 h30" stroke="var(--chalk)" stroke-width="1.6" stroke-dasharray="4 3" />
    </svg>
  );
}
