import type { StyleThumbProps } from "./types";

/** anim_2d — see `STYLE_CATALOG.anim_2d.direction` for the look this stands for. */
export function Anim2dThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <circle cx="22" cy="40" r="7" fill="var(--accent-1)" />
      <circle cx="46" cy="28" r="5" fill="var(--accent-1)" opacity="0.6" />
      <circle cx="68" cy="18" r="3.5" fill="var(--accent-1)" opacity="0.35" />
      <path d="M14 50 h70" stroke="var(--chalk-dim)" stroke-width="1.6" />
      <path
        d="M26 33 q14 -14 30 -12"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.2"
        stroke-dasharray="3 3"
      />
    </svg>
  );
}
