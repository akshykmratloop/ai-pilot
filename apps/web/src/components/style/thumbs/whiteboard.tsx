import type { StyleThumbProps } from "./types";

/** whiteboard — see `STYLE_CATALOG.whiteboard.direction` for the look this stands for. */
export function WhiteboardThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="10"
        y="10"
        width="76"
        height="34"
        rx="2"
        fill="none"
        stroke="var(--chalk-dim)"
        stroke-width="1.4"
      />
      <path
        d="M18 34 q10 -14 20 -4 q10 10 20 -8"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <path d="M58 22 l10 12 l6 -4 z" fill="var(--accent-1)" />
      <path d="M66 36 l6 12" stroke="var(--chalk)" stroke-width="2" stroke-linecap="round" />
    </svg>
  );
}
