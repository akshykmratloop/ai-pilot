// The four vendored script paths the sandboxed board may load, in one place.
//
// §3.2 fixes ONE CSP for the persistent frame — identical for every preset, lesson and language —
// so the frame is created once per class and never rebuilt. A fixed CSP names its script URLs
// literally, which means a renamed build artifact is the one way a "fixed" CSP gets un-fixed: the
// frame would boot with a `script-src` that no longer matches what the page serves, and the failure
// arrives as a blank board at runtime rather than as a red test.
//
// So the CSP, the build scripts that emit the artifacts and the documents that reference them all
// read these same strings. `vendorPaths.test.ts` asserts the CSP contains exactly these four.
//
// **Why `.mjs` and not `.ts`:** `scripts/build-board.mjs` and `scripts/build-three.mjs` are plain
// Node ESM run by `predev`/`prebuild`, and `ci.yml` pins only `node-version: 22`, where unflagged
// type-stripping of an imported `.ts` file is not dependable. A `.d.mts` beside this file gives
// TypeScript the types, so the source of truth is one file rather than a constant and its copy.
//
// `chart` and `katex` do not exist until task 1.8c and are listed anyway: `script-src` is a match
// list, not a fetch list, so a listed URL that nothing references is inert — and adding one later
// would mean rebuilding the frame, which is the single thing slice 3 exists to prevent.

/** The board engine: `board-engine/index.ts`, bundled by `scripts/build-board.mjs`. */
export const BOARD_VENDOR_PATH = "/vendor/board.iife.js";

/** Chart.js, lazily injected by the chart renderer (task 1.8c). */
export const CHART_VENDOR_PATH = "/vendor/chart.iife.js";

/** KaTeX, lazily injected by the `tex` renderer (task 1.8c). */
export const KATEX_VENDOR_PATH = "/vendor/katex.iife.js";

/** The three.js core, bundled by `scripts/build-three.mjs`. */
export const THREE_VENDOR_PATH = "/vendor/three.iife.js";

/**
 * Every vendored script the fixed CSP permits, in the order it writes them.
 *
 * Frozen because it is read by a CSP builder, two build scripts and their tests; a caller that
 * could push onto it could widen the policy from the outside.
 */
export const VENDOR_SCRIPT_PATHS = Object.freeze([
  BOARD_VENDOR_PATH,
  CHART_VENDOR_PATH,
  KATEX_VENDOR_PATH,
  THREE_VENDOR_PATH,
]);
