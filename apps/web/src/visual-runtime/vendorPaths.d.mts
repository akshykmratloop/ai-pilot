// Types for `vendorPaths.mjs`. The values live there because two `.mjs` build scripts import them
// (see that file's header); this is how TypeScript sees them without a second copy.

export declare const BOARD_VENDOR_PATH: "/vendor/board.iife.js";
export declare const CHART_VENDOR_PATH: "/vendor/chart.iife.js";
export declare const KATEX_VENDOR_PATH: "/vendor/katex.iife.js";
export declare const THREE_VENDOR_PATH: "/vendor/three.iife.js";

/** Readonly so a consumer cannot widen the policy the CSP is built from. */
export declare const VENDOR_SCRIPT_PATHS: readonly [
  "/vendor/board.iife.js",
  "/vendor/chart.iife.js",
  "/vendor/katex.iife.js",
  "/vendor/three.iife.js",
];
