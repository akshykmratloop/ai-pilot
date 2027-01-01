import type { StyleThumbProps } from "./types";

/** hierarchy_tree — see `STYLE_CATALOG.hierarchy_tree.direction` for the look this stands for. */
export function HierarchyTreeThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect x="38" y="8" width="20" height="10" rx="2" fill="var(--accent-1)" />
      <path
        d="M48 18 v8 M24 26 h48 M24 26 v8 M48 26 v8 M72 26 v8"
        stroke="var(--chalk)"
        stroke-width="1.4"
        fill="none"
      />
      <rect
        x="14"
        y="34"
        width="20"
        height="10"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect
        x="38"
        y="34"
        width="20"
        height="10"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <rect
        x="62"
        y="34"
        width="20"
        height="10"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
    </svg>
  );
}
