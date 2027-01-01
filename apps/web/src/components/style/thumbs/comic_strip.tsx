import type { StyleThumbProps } from "./types";

/** comic_strip — see `STYLE_CATALOG.comic_strip.direction` for the look this stands for. */
export function ComicStripThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="8"
        y="12"
        width="24"
        height="36"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <rect
        x="36"
        y="12"
        width="24"
        height="36"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <rect
        x="64"
        y="12"
        width="24"
        height="36"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <circle cx="20" cy="26" r="5" fill="var(--accent-2)" />
      <path d="M42 34 l6 -8 l6 8 z" fill="var(--accent-1)" />
      <path
        d="M70 22 h12 M70 30 h8"
        stroke="var(--chalk-dim)"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  );
}
