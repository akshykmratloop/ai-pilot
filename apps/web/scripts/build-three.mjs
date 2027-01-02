// Bundles the three.js core (no addons) into a self-contained, minified IIFE that
// exposes the global `THREE`. The sandboxed blackboard iframe loads it by absolute URL
// because its opaque origin cannot resolve relative paths.
//
// Output: the path `THREE_VENDOR_PATH` names, under apps/web/public (gitignored build artifact).
// That constant is shared with the frame's fixed CSP and with `prepareVisual.ts`, so a rename moves
// all three at once instead of leaving a policy that names a file nobody writes.
/* global console, process */
import { mkdir, readFile, stat } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { THREE_VENDOR_PATH } from "../src/visual-runtime/vendorPaths.mjs";
import { buildVendorBundle } from "./bundleOptions.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_FILE = resolve(WEB_ROOT, "public", ...THREE_VENDOR_PATH.split("/").filter(Boolean));

async function bundleThree() {
  await mkdir(dirname(OUT_FILE), { recursive: true });
  // Through the shared options, which prepend three's MIT notice. This artifact has been served
  // without it since the day it was first built.
  await buildVendorBundle({
    stdin: {
      contents: 'export * from "three";',
      resolveDir: WEB_ROOT,
      sourcefile: "three-entry.js",
      loader: "js",
    },
    globalName: "THREE",
    outfile: OUT_FILE,
    label: "three",
  });
}

/** Evaluates the bundle in an isolated VM context and asserts the global is usable. */
async function verifyBundle() {
  const info = await stat(OUT_FILE);
  if (info.size === 0) throw new Error(`three bundle is empty: ${OUT_FILE}`);

  const code = await readFile(OUT_FILE, "utf8");
  if (!code.startsWith("/*!")) throw new Error("three bundle carries no licence banner");
  const sandbox = { console, self: undefined, window: undefined, document: undefined };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: basename(OUT_FILE) });

  const three = sandbox.THREE;
  if (typeof three !== "object" || three === null) throw new Error("global THREE was not defined");
  if (typeof three.WebGLRenderer !== "function") throw new Error("THREE.WebGLRenderer missing");
  if (typeof three.Scene !== "function") throw new Error("THREE.Scene missing");
  return { bytes: info.size, revision: String(three.REVISION) };
}

try {
  await bundleThree();
  const { bytes, revision } = await verifyBundle();
  console.log(`three r${revision} bundled -> ${OUT_FILE} (${(bytes / 1024).toFixed(0)} KiB)`);
} catch (error) {
  console.error("build-three failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
