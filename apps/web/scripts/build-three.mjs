// Bundles the three.js core (no addons) into a self-contained, minified IIFE that
// exposes the global `THREE`. The sandboxed blackboard iframe loads it by absolute URL
// because its opaque origin cannot resolve relative paths.
//
// Output: apps/web/public/vendor/three.iife.js (gitignored build artifact).
/* global console, process */
import { build } from "esbuild";
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(SCRIPT_DIR, "..");
const OUT_FILE = resolve(WEB_ROOT, "public", "vendor", "three.iife.js");

async function bundleThree() {
  await mkdir(dirname(OUT_FILE), { recursive: true });
  await build({
    stdin: {
      contents: 'export * from "three";',
      resolveDir: WEB_ROOT,
      sourcefile: "three-entry.js",
      loader: "js",
    },
    bundle: true,
    minify: true,
    format: "iife",
    globalName: "THREE",
    platform: "browser",
    target: ["es2020"],
    legalComments: "none",
    logLevel: "warning",
    outfile: OUT_FILE,
  });
}

/** Evaluates the bundle in an isolated VM context and asserts the global is usable. */
async function verifyBundle() {
  const info = await stat(OUT_FILE);
  if (info.size === 0) throw new Error(`three bundle is empty: ${OUT_FILE}`);

  const code = await readFile(OUT_FILE, "utf8");
  const sandbox = { console, self: undefined, window: undefined, document: undefined };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: "three.iife.js" });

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
