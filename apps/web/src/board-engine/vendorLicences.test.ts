// @vitest-environment node
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bundledPackages,
  installedLicenceText,
  licenceBanner,
  noticeFileFor,
  noticeTextFor,
  packageRootOf,
} from "../../scripts/vendorLicences.mjs";
import { buildVendorBundle } from "../../scripts/bundleOptions.mjs";

/**
 * Every third-party package we SERVE carries its licence, and the check is driven by the build.
 *
 * Both vendor bundles minify with `legalComments: "none"` and `public/vendor/` is gitignored, so
 * before this there was no notice in anything we shipped — a live MIT breach in a public repo, not
 * a hypothetical one. The mechanism is a banner assembled from committed texts; this is what keeps
 * the committed set complete as vendors arrive.
 *
 * **Driven by `metafile.inputs`, never by `package.json`.** `roughjs` alone drags in four more MIT
 * packages, one of them (`hachure-fill`) unconditionally through `generator → renderer →
 * fillers/filler` even though this renderer asks for no fill. Under this repo's isolated pnpm
 * layout those four are not reachable as `apps/web/node_modules/<pkg>` at all, so a dependency-map
 * test would have passed while shipping four unnoticed licences.
 */

// `import.meta.dirname`, not `new URL(...).pathname`: on Windows the latter yields a
// percent-encoded path with a leading slash, which esbuild cannot resolve.
const BOARD_ENTRY = join(import.meta.dirname, "index.ts");
const WEB_ROOT = resolve(import.meta.dirname, "..", "..");

const board = await buildVendorBundle({ entryPoints: [BOARD_ENTRY], globalName: "AriaBoard" });

describe("packageRootOf", () => {
  it("finds a package root inside a nested path", () => {
    expect(packageRootOf("../../node_modules/points-on-curve/lib/curve.js")).toBe(
      "../../node_modules/points-on-curve",
    );
  });

  it("keeps a scoped package whole", () => {
    expect(packageRootOf("node_modules/@scope/pkg/dist/index.js")).toBe("node_modules/@scope/pkg");
  });

  it("takes the LAST node_modules, which is where a nested install really lives", () => {
    expect(packageRootOf("node_modules/a/node_modules/b/index.js")).toBe(
      "node_modules/a/node_modules/b",
    );
  });

  it("returns null for our own sources", () => {
    expect(packageRootOf("src/board-engine/render.ts")).toBeNull();
  });
});

describe("bundledPackages under this repo's isolated pnpm layout", () => {
  /**
   * The case a `node_modules/<pkg>` lookup gets wrong.
   *
   * pnpm symlinks only DIRECT dependencies into `apps/web/node_modules`; rough's four transitive
   * packages exist solely as `node_modules/.pnpm/<pkg>@<version>/node_modules/<pkg>/`. This feeds
   * that real path shape through the real function, so the licence set cannot quietly lose four
   * packages the day a renderer imports rough.
   */
  it("reads a package that lives only in the .pnpm store", () => {
    const input = "../../node_modules/.pnpm/roughjs@4.6.6/node_modules/roughjs/bin/generator.js";
    const [pkg] = bundledPackages({ inputs: { [input]: {} } });
    expect(pkg?.name).toBe("roughjs");
    expect(pkg?.version).toBe("4.6.6");
    expect(pkg?.license).toBe("MIT");
  });

  it("ignores our own sources", () => {
    expect(bundledPackages({ inputs: { "src/board-engine/render.ts": {} } })).toEqual([]);
  });
});

describe("the board bundle's third-party packages", () => {
  it("are discovered from the build rather than from a hand-kept list", () => {
    // Zero is a legitimate answer until a renderer imports a vendor, so this asserts the mechanism
    // ran rather than a count: `inputs` must be populated for the package set to mean anything.
    expect(Object.keys(board.metafile.inputs).length).toBeGreaterThan(10);
  });

  it("each have a committed notice naming the INSTALLED version", () => {
    for (const pkg of board.packages) {
      expect(() => noticeTextFor(pkg), `${pkg.name}@${pkg.version}`).not.toThrow();
      expect(noticeFileFor(pkg)).toContain(pkg.version);
    }
  });

  it("each carry a notice that still matches what the package ships", () => {
    for (const pkg of board.packages) {
      const installed = installedLicenceText(pkg);
      if (installed === null) continue;
      expect(noticeTextFor(pkg), `${pkg.name}@${pkg.version} notice has drifted`).toBe(installed);
    }
  });

  it("are all MIT, which is what §3.1's vendored set promises", () => {
    for (const pkg of board.packages) expect(pkg.license, pkg.name).toBe("MIT");
  });
});

describe("the banner", () => {
  it("names a package's id, version and licence body", () => {
    const text = licenceBanner([
      { name: "roughjs", version: "4.6.6", license: "MIT", root: "node_modules/roughjs" },
    ]);
    expect(text.startsWith("/*!")).toBe(true);
    expect(text).toContain("roughjs 4.6.6 (MIT)");
    expect(text).toContain("Permission is hereby granted");
    expect(text.endsWith("*/")).toBe(true);
  });

  it("refuses to build a banner for a package nobody committed a notice for", () => {
    expect(() =>
      licenceBanner([
        { name: "roughjs", version: "9.9.9", license: "MIT", root: "node_modules/roughjs" },
      ]),
    ).toThrow(/no committed licence notice/);
  });
});

describe("three, which has shipped without its notice since it was first bundled", () => {
  it("has a committed notice matching its installed version", () => {
    const meta = JSON.parse(
      readFileSync(join(WEB_ROOT, "node_modules", "three", "package.json"), "utf8"),
    ) as { version: string; license: string };
    const pkg = {
      name: "three",
      version: meta.version,
      license: meta.license,
      root: "node_modules/three",
    };
    expect(() => noticeTextFor(pkg), `three@${meta.version}`).not.toThrow();
  });
});
