// Types for `vendorLicences.mjs`. The values live there because the two `.mjs` build scripts import
// them; `vendorLicences.test.ts` is the third caller and `tsconfig.json` sets `allowJs: false`, so
// this is how TypeScript sees them without a second copy. Same pattern as
// `src/visual-runtime/vendorPaths.d.mts`.

import type { BundledPackage } from "./bundleOptions.d.mts";

export declare const WEB_ROOT: string;
export declare const NOTICE_DIR: string;

/** The package root inside a bundled input path, or null when the input is one of our own sources. */
export declare function packageRootOf(inputPath: string): string | null;

/** Every third-party package an esbuild metafile's inputs came from, sorted by name. */
export declare function bundledPackages(metafile: {
  inputs?: Record<string, unknown>;
}): BundledPackage[];

export declare function noticeFileFor(pkg: { name: string; version: string }): string;

/** Throws, naming the file to commit, when a bundled package has no committed notice. */
export declare function noticeTextFor(pkg: { name: string; version: string }): string;

/** What the installed package itself ships, or null when it ships no licence file. */
export declare function installedLicenceText(pkg: { root: string }): string | null;

export declare function licenceBanner(packages: readonly BundledPackage[]): string;

export declare function reportPackages(label: string, packages: readonly BundledPackage[]): void;
