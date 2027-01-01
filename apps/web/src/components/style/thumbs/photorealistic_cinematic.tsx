import type { StyleThumbProps } from "./types";

/** photorealistic_cinematic — see `STYLE_CATALOG.photorealistic_cinematic.direction` for the look this stands for. */
export function PhotorealisticCinematicThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="6" y="6" width="84" height="8" fill="var(--chalk)" opacity="0.15" />
      <rect x="6" y="46" width="84" height="8" fill="var(--chalk)" opacity="0.15" />
      <circle cx="48" cy="30" r="14" fill="var(--chalk-dim)" />
      <circle cx="42" cy="24" r="5" fill="var(--chalk)" opacity="0.8" />
      <ellipse cx="48" cy="46" rx="18" ry="3" fill="var(--chalk)" opacity="0.2" />
    </svg>
  );
}
