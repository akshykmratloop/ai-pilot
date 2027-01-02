// Types for `bundleOptions.mjs`. The values live there because two `.mjs` build scripts import
// them; `bundle.test.ts` is the third caller, and `tsconfig.json` sets `allowJs: false`, so this is
// how TypeScript sees them without a second copy. Same pattern as
// `src/visual-runtime/vendorPaths.d.mts`.

export interface BundledPackage {
  name: string;
  version: string;
  license: string;
  /** The package's own root directory, relative to `apps/web` or absolute. */
  root: string;
}

export interface VendorBundleRequest {
  entryPoints?: readonly string[];
  stdin?: { contents: string; resolveDir: string; sourcefile: string; loader: string };
  globalName: string;
  /** Omitted for an in-memory build, which is what the byte-budget test makes. */
  outfile?: string;
  /** Printed with the bundled package list, so a new vendor is visible in CI output. */
  label?: string;
}

export interface VendorBundleResult {
  packages: readonly BundledPackage[];
  metafile: { inputs: Record<string, unknown>; outputs: Record<string, unknown> };
  /** The built code when no `outfile` was given, else null. */
  code: string | null;
}

export declare function buildVendorBundle(
  request: VendorBundleRequest,
): Promise<VendorBundleResult>;
