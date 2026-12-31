/**
 * The single source for every colour, duration, easing and spacing step in the app.
 *
 * Why this file exists: the board palette used to live in two places — `app/globals.css` and
 * `visual-runtime/sandboxDocument.ts` — and they drifted apart on 6 of 7 colours, so the picture
 * drawn inside the board used different chalk than the UI around it. The test that was meant to
 * catch that only checked the variable NAMES. `tokens.drift.test.ts` is the guard that replaces it.
 *
 * Consumers follow one rule: import these values where an import is possible, and assert equality
 * in `tokens.drift.test.ts` where it is not (plain CSS, SVG, JSON, and `apps/api`, which must never
 * import from `apps/web`).
 */

/** A `#rrggbb` literal. Lowercase by convention so the drift scan compares without normalising. */
type Hex = `#${string}`;

/**
 * The chalkboard. Constant in both themes — a blackboard looks the same at night.
 *
 * Values are §8:743 of the approved plan, which is the canonical set and matches NEITHER of the two
 * forked files it replaces: `--chalk` came from the sandbox, `--chalk-dim` from neither, the four
 * accents from `globals.css`.
 *
 * `--board-frame` is deliberately kept at its current value. §8's `--frame #a6733f` is a re-hue of
 * THIS token (§8 describes the same "12 px teak frame"), so task 4.1 should rename and re-hue it
 * rather than introduce a second frame colour.
 */
export const BOARD_TOKENS = {
  "--board-bg": "#1c2b27",
  "--board-frame": "#7a5a36",
  "--chalk": "#f4f1e8",
  "--chalk-dim": "#b7c0b8",
  "--accent-1": "#f2c94c",
  "--accent-2": "#7fc8f5",
  "--accent-3": "#8fd48c",
  "--accent-4": "#f28b7b",
} as const satisfies Record<`--${string}`, Hex>;

/** What each board colour MEANS. `apps/api`'s visual prompt names these roles to the model, and it
 *  cannot import this file, so `tokens.drift.test.ts` asserts the prompt still agrees with it. */
export const BOARD_ROLES = {
  "--chalk": "main text/lines",
  "--chalk-dim": "secondary",
  "--accent-1": "warm yellow",
  "--accent-2": "sky blue",
  "--accent-3": "leaf green",
  "--accent-4": "coral red",
} as const satisfies Partial<Record<keyof typeof BOARD_TOKENS, string>>;

/**
 * The board's font stack. No webfont: a `srcdoc` frame has an opaque origin and cannot see
 * `next/font` faces, and embedding one measured 2.3-2.9x over the §3.2 estimate — which under a
 * single route lands in the EAGER bundle, 3-4x the §3.11 budget. Browsers fall back per glyph, so
 * naming the platform Devanagari faces explicitly is what makes C3 hold today. The chalk handwriting
 * face is booked to 1.8a; see the TASKS.md deferral row for the mechanism and the measured sizes.
 */
export const BOARD_FONT_STACK =
  "'Nirmala UI','Noto Sans Devanagari','Kohinoor Devanagari',system-ui,sans-serif";

/** Paper — follows the theme. Light is the default; dark is `@variant dark` in `tokens.css`. */
export const PAPER_TOKENS_LIGHT = {
  "--bg": "#f6f1e7",
  "--surface": "#fffcf5",
  "--surface-2": "#ede6d6",
  "--border": "#d6cdb9",
  "--text": "#1d2925",
  "--text-dim": "#566460",
  "--brand": "#1f5c4b",
  "--brand-contrast": "#fbf7ee",
  "--accent": "#e3b23c",
  "--danger": "#b3402b",
  "--ring": "#2c7a63",
} as const satisfies Record<`--${string}`, Hex>;

export const PAPER_TOKENS_DARK = {
  "--bg": "#111917",
  "--surface": "#192421",
  "--surface-2": "#22312d",
  "--border": "#34463f",
  "--text": "#efe9dc",
  "--text-dim": "#a7b1aa",
  "--brand": "#7ccbac",
  "--brand-contrast": "#0f1f1a",
  "--accent": "#f1c85a",
  "--danger": "#f39a8b",
  "--ring": "#9ad9c0",
} as const satisfies Record<`--${string}`, Hex>;

/** Motion. `--ease-out` was referenced at `OpeningCard.tsx:14` and never declared anywhere. */
export const DURATIONS = {
  "--dur-tap": "90ms",
  "--dur-micro": "140ms",
  "--dur-state": "220ms",
  "--dur-enter": "320ms",
} as const;

export const EASINGS = {
  "--ease-out": "cubic-bezier(0.2, 0, 0, 1)",
  "--ease-chalk": "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

/** The spacing scale, previously only a prose comment in `globals.css`. Px values, 4-based. */
export const SPACING = [4, 8, 12, 16, 24, 32, 48] as const;

/**
 * Every foreground/background pair that carries meaning, with the ratio it must clear.
 * Table-driven on purpose: task 4.1 adds the mood hues and their saturation steps, and §8 asks for
 * the contrast table to cover "every mood block at every saturation step" — with this shape they
 * enter the table and are covered with no new test.
 */
export const CONTRAST_PAIRS = [
  { fg: "--text", bg: "--bg", min: 4.5 },
  { fg: "--text", bg: "--surface", min: 4.5 },
  { fg: "--text", bg: "--surface-2", min: 4.5 },
  { fg: "--text-dim", bg: "--bg", min: 4.5 },
  { fg: "--text-dim", bg: "--surface", min: 4.5 },
  { fg: "--brand-contrast", bg: "--brand", min: 4.5 },
  { fg: "--ring", bg: "--bg", min: 3 },
  { fg: "--danger", bg: "--bg", min: 4.5 },
] as const satisfies ReadonlyArray<{ fg: PaperToken; bg: PaperToken; min: number }>;

/** Board text is always read against the board, which is constant in both themes. */
export const BOARD_CONTRAST_PAIRS = [
  "--chalk",
  "--chalk-dim",
  "--accent-1",
  "--accent-2",
  "--accent-3",
  "--accent-4",
] as const satisfies ReadonlyArray<BoardToken>;

/**
 * Roles deliberately NOT asserted, each with the reason. `--accent` measures 1.75:1 on `--bg` and
 * is used only by `::selection` and the theme export — no component applies a `*-accent` utility and
 * focus rings use `--ring`. §8 keeps the base palette, so this is excluded rather than re-hued.
 *
 * RULE: any role that becomes a text or control surface must move into `CONTRAST_PAIRS`.
 */
export const DECORATIVE_ROLES = {
  "--accent": "::selection only; 1.75:1 on --bg; no component uses a *-accent utility",
  "--border": "1px chrome, never text",
  "--board-frame": "the teak frame, never text",
} as const;

export type BoardToken = keyof typeof BOARD_TOKENS;
export type PaperToken = keyof typeof PAPER_TOKENS_LIGHT;
