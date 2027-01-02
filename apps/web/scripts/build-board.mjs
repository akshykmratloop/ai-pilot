// Bundles the SceneScript board engine into a self-contained, minified IIFE exposing the global
// `AriaBoard`. The sandboxed blackboard iframe loads it by absolute URL, because its opaque origin
// cannot resolve a relative path.
//
// Output: the path `BOARD_VENDOR_PATH` names, under apps/web/public (gitignored build artifact).
// That constant is shared with the frame's fixed CSP, because a renamed artifact and a CSP that
// still names the old one is a blank board at runtime rather than a failing test.
//
// The BUDGET is asserted by src/board-engine/bundle.test.ts, which builds the same entry in-process
// rather than reading this artifact — a test that reads the file passes vacuously on a clean
// checkout and silently measures a stale one otherwise. This script ships the bytes; that test
// guards them.
/* global Buffer, console, process */
import { mkdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { BOARD_VENDOR_PATH } from "../src/visual-runtime/vendorPaths.mjs";
import { buildVendorBundle } from "./bundleOptions.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(SCRIPT_DIR, "..");
const ENTRY = resolve(WEB_ROOT, "src", "board-engine", "index.ts");
const OUT_FILE = resolve(WEB_ROOT, "public", ...BOARD_VENDOR_PATH.split("/").filter(Boolean));

/** §3.11: the whole eager board bundle, engine plus the four vendored libraries, gzipped. */
const TOTAL_BUDGET_BYTES = 120 * 1024;

async function bundleBoard() {
  await mkdir(dirname(OUT_FILE), { recursive: true });
  // Through the SHARED options, which is also what `bundle.test.ts` measures: the licence banner
  // costs bytes, and a test that built with its own options would report a budget for a file we do
  // not serve.
  const { packages } = await buildVendorBundle({
    entryPoints: [ENTRY],
    globalName: "AriaBoard",
    outfile: OUT_FILE,
    label: "board engine",
  });
  return packages;
}

/**
 * Evaluates the bundle with no DOM at all, which is what the frame looks like before the parent
 * sends it anything: the engine takes a `Document` as an argument, so it must LOAD without one.
 */
async function verifyBundle(packages) {
  const info = await stat(OUT_FILE);
  if (info.size === 0) throw new Error(`board bundle is empty: ${OUT_FILE}`);

  const code = await readFile(OUT_FILE, "utf8");
  // The notice has to be IN the artifact, not merely in `vendor-licences/`. Checked here as well as
  // in `bundle.test.ts`, because this is the file that actually gets served. Conditional because
  // the engine legitimately bundles nothing third-party until a renderer imports a vendor.
  if (packages.length > 0 && !code.startsWith("/*!")) {
    throw new Error("board bundle carries no licence banner");
  }
  const sandbox = { console, self: undefined, window: undefined, document: undefined };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: basename(OUT_FILE) });

  const board = sandbox.AriaBoard;
  if (typeof board !== "object" || board === null)
    throw new Error("global AriaBoard was not defined");
  for (const name of ["parseScene", "render", "restyle", "presetFor", "connect"]) {
    if (typeof board[name] !== "function") throw new Error(`AriaBoard.${name} is missing`);
  }
  if (code.includes("ZodError")) throw new Error("Zod reached the board bundle");

  return { bytes: info.size, gzip: gzipSync(Buffer.from(code, "utf8")).length };
}

try {
  const packages = await bundleBoard();
  const { bytes, gzip } = await verifyBundle(packages);
  const share = ((gzip / TOTAL_BUDGET_BYTES) * 100).toFixed(0);
  console.log(
    `board engine bundled -> ${OUT_FILE} ` +
      `(${(bytes / 1024).toFixed(1)} KiB raw, ${(gzip / 1024).toFixed(1)} KiB gzip, ` +
      `${share}% of the 120 KiB eager budget)`,
  );
} catch (error) {
  console.error("build-board failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
