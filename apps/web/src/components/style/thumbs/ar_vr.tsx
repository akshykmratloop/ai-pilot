import type { StyleThumbProps } from "./types";

/** ar_vr — see `STYLE_CATALOG.ar_vr.direction` for the look this stands for. */
export function ArVrThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="14"
        y="20"
        width="68"
        height="22"
        rx="8"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.8"
      />
      <circle cx="34" cy="31" r="6" fill="var(--accent-2)" />
      <circle cx="62" cy="31" r="6" fill="var(--accent-2)" />
      <path d="M14 26 l-6 2 M82 26 l6 2" stroke="var(--chalk-dim)" stroke-width="1.6" />
    </svg>
  );
}
