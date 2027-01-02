// The one set of esbuild options every vendor bundle is built with — by the two build scripts AND
// by `src/board-engine/bundle.test.ts`.
//
// Shared because the test asserts a byte budget. If the test kept its own options it would measure
// a file that is not the file we serve: no licence banner, so a number that is wrong by however
// many bytes the notices cost, and no way to assert the notice is actually IN the artifact rather
// than merely sitting in `vendor-licences/`.
import { build } from "esbuild";
import { bundledPackages, licenceBanner, reportPackages } from "./vendorLicences.mjs";

/** Shared by every vendor artifact: an IIFE a sandboxed frame can load from an opaque origin. */
export function vendorBuildOptions({ entryPoints, stdin, globalName }) {
  return {
    ...(entryPoints ? { entryPoints } : {}),
    ...(stdin ? { stdin } : {}),
    bundle: true,
    minify: true,
    format: "iife",
    globalName,
    platform: "browser",
    target: ["es2020"],
    // Not "eof": measured to add zero bytes, because the vendored packages carry no legal comment
    // markers. `vendorLicences.mjs` explains why the banner is the mechanism instead.
    legalComments: "none",
    metafile: true,
  };
}

/**
 * Builds twice, and the second pass is what ships.
 *
 * The banner has to name exactly the packages the bundle contains, and only a build knows what
 * those are — so pass one produces the metafile, the package set comes out of it, and pass two
 * prepends the notices. esbuild takes well under a second on these entries, and the alternative is
 * a hand-kept list that goes stale the first time a transitive dependency changes.
 */
export async function buildVendorBundle({ entryPoints, stdin, globalName, outfile, label }) {
  const options = vendorBuildOptions({ entryPoints, stdin, globalName });
  const probe = await build({ ...options, logLevel: "silent", write: false });
  const packages = bundledPackages(probe.metafile);
  if (label) reportPackages(label, packages);
  const banner = packages.length > 0 ? { js: licenceBanner(packages) } : undefined;
  const result = await build({
    ...options,
    ...(banner ? { banner } : {}),
    logLevel: outfile ? "warning" : "silent",
    ...(outfile ? { outfile } : { write: false }),
  });
  return {
    packages,
    metafile: result.metafile,
    code: outfile ? null : (result.outputFiles?.[0]?.text ?? ""),
  };
}
