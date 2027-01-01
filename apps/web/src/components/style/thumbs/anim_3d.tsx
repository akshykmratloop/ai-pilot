import type { StyleThumbProps } from "./types";

/** anim_3d — see `STYLE_CATALOG.anim_3d.direction` for the look this stands for. */
export function Anim3dThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path d="M34 18 l24 -6 l20 10 l-24 6 z" fill="var(--chalk)" opacity="0.9" />
      <path d="M34 18 v22 l24 8 V26 z" fill="var(--accent-2)" />
      <path d="M78 22 v22 l-20 12 V26 z" fill="var(--accent-2)" opacity="0.55" />
      <path
        d="M12 30 a10 10 0 0 0 16 8"
        fill="none"
        stroke="var(--accent-1)"
        stroke-width="1.6"
        marker-end=""
      />
    </svg>
  );
}
