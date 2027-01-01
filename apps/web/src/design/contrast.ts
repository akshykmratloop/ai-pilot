/**
 * WCAG 2.1 relative luminance and contrast ratio, as arithmetic over the token hexes.
 *
 * Why not axe: jsdom resolves no computed colour (`vitest.config.ts` does no CSS processing and
 * `src/test/setup.ts` never imports `globals.css`), so axe's `color-contrast` rule returns
 * *incomplete*, not *pass* — a green that is structurally blind to the exact thing the token work is
 * about. This cannot be incomplete. The real in-browser run now exists beside it, with the rule
 * ENABLED, in `apps/web/e2e/a11y.spec.ts`.
 *
 * Formulas: https://www.w3.org/TR/WCAG21/#dfn-relative-luminance and #dfn-contrast-ratio
 */

const SRGB_THRESHOLD = 0.04045;
const CHANNEL_MAX = 255;

/** WCAG's per-channel linearisation. Exported only so the test can pin it against known values. */
export function linearise(channel: number): number {
  const c = channel / CHANNEL_MAX;
  return c <= SRGB_THRESHOLD ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function parseHex(hex: string): readonly [number, number, number] {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff] as const;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * linearise(r) + 0.7152 * linearise(g) + 0.0722 * linearise(b);
}

/** Contrast ratio, 1..21. Order-independent: the lighter colour is always the numerator. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}
