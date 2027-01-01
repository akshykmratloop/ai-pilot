import type { StyleThumbProps } from "./types";

/** flowchart — see `STYLE_CATALOG.flowchart.direction` for the look this stands for. */
export function FlowchartThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="10"
        y="22"
        width="22"
        height="16"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <rect
        x="62"
        y="22"
        width="24"
        height="16"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <path d="M32 30 h26" stroke="var(--accent-2)" stroke-width="1.8" />
      <path d="M58 30 l-5 -3 v6 z" fill="var(--accent-2)" />
      <path d="M44 38 v10 h-18" stroke="var(--chalk-dim)" stroke-width="1.4" fill="none" />
    </svg>
  );
}
