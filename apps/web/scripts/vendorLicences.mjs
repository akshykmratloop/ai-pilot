// The MIT notices that have to travel with every vendor bundle we serve.
//
// Both build scripts minify with `legalComments: "none"` and `apps/web/public/vendor/` is
// gitignored, so until this existed NOTHING we served carried the notice MIT requires — already
// true of three.iife.js, and true of board.iife.js the moment rough.js was bundled into it.
// `legalComments: "eof"` is not the fix and was measured rather than assumed: it adds ZERO bytes,
// because rough's published `bin/**` carries no `/*!` or `@license` marker at all. A build flag
// that looks like compliance and ships nothing is worse than no flag, so the banner below is the
// whole mechanism.
//
// The committed texts under `vendor-licences/` are the source of truth, because `node_modules` is
// not in git. Which packages need one is NOT read from `package.json`: rough pulls in four more MIT
// packages, and under this repo's isolated pnpm layout they live only in
// `node_modules/.pnpm/<pkg>@<version>/node_modules/<pkg>/`, so a `node_modules/<pkg>` lookup from
// apps/web would miss four of the six. The set comes from esbuild's own metafile instead — one
// source for the package list, its version and its licence text.
/* global console */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const WEB_ROOT = resolve(SCRIPT_DIR, "..");
export const NOTICE_DIR = resolve(WEB_ROOT, "vendor-licences");

/** `…/node_modules/points-on-curve/lib/curve.js` → the package's own root. Null for our sources. */
export function packageRootOf(inputPath) {
  const parts = inputPath.split("/");
  const last = parts.lastIndexOf("node_modules");
  if (last < 0 || parts.length < last + 2) return null;
  // A scoped package is two segments, so `@scope/name` stays one package rather than becoming `@scope`.
  const span = parts[last + 1]?.startsWith("@") ? 2 : 1;
  if (parts.length < last + 1 + span) return null;
  return parts.slice(0, last + 1 + span).join("/");
}

/**
 * Every third-party package in a built bundle, by its own root directory.
 *
 * Keyed by directory rather than by name: pnpm can legitimately place one name at two versions,
 * and a Map keyed by name would silently keep whichever came last.
 */
export function bundledPackages(metafile) {
  const roots = new Map();
  for (const input of Object.keys(metafile?.inputs ?? {})) {
    const root = packageRootOf(input);
    if (root !== null) roots.set(root, readPackage(root));
  }
  return [...roots.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function readPackage(root) {
  const meta = JSON.parse(readFileSync(resolve(WEB_ROOT, root, "package.json"), "utf8"));
  return { name: meta.name, version: meta.version, license: meta.license, root };
}

export function noticeFileFor({ name, version }) {
  return join(NOTICE_DIR, `${name.replace("/", "-")}-${version}.txt`);
}

/** The committed notice text, or a message naming exactly what to commit. */
export function noticeTextFor(pkg) {
  try {
    return readFileSync(noticeFileFor(pkg), "utf8").trimEnd();
  } catch {
    throw new Error(
      `no committed licence notice for ${pkg.name}@${pkg.version}: copy its LICENSE to ${noticeFileFor(pkg)}`,
    );
  }
}

/** What the package itself ships, so a committed copy cannot drift from the installed version. */
export function installedLicenceText(pkg) {
  const dir = resolve(WEB_ROOT, pkg.root);
  const file = readdirSync(dir).find((name) => /^licen[cs]e/i.test(name));
  if (file === undefined) return null;
  return readFileSync(join(dir, file), "utf8").replace(/\r\n/g, "\n").trimEnd();
}

/**
 * One `/*!` comment naming every bundled package, its version and its full licence text.
 *
 * First thing in the file on purpose: a reader, a licence scanner and `bundle.test.ts` all find it
 * without parsing the minified body.
 */
export function licenceBanner(packages) {
  const bodies = packages.map(
    (pkg) => `${pkg.name} ${pkg.version} (${pkg.license})\n\n${noticeTextFor(pkg)}`,
  );
  return `/*!\n Third-party software bundled into this file:\n\n${bodies.join("\n\n---\n\n")}\n*/`;
}

/** Prints the package list a build bundled, so a vendor arriving silently is visible in CI output. */
export function reportPackages(label, packages) {
  const names = packages.map((pkg) => `${pkg.name}@${pkg.version}`).join(", ");
  console.log(`${label} bundles ${packages.length} third-party package(s): ${names || "none"}`);
}
