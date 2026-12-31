import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BOARD_ROLES, BOARD_TOKENS, PAPER_TOKENS_DARK, PAPER_TOKENS_LIGHT } from "./tokens";

/**
 * The guard that the old test was not.
 *
 * `sandboxDocument.test.ts` iterated the seven board variable NAMES and asserted each appeared in
 * the style string, so six of the seven VALUES drifted apart from `globals.css` unnoticed. This test
 * compares values, in both directions, as a closed set: an unlisted colour literal anywhere under
 * `apps/web/src` fails, so a colour added tomorrow to a consumer but not to `tokens.ts` is caught
 * too.
 */

const WEB_SRC = join(import.meta.dirname, "..");
const APP = join(WEB_SRC, "app");
const read = (...parts: string[]) => readFileSync(join(...parts), "utf8");

/**
 * Names are shared between the two paper themes, so the VALUE set has to be the union of all three
 * objects' values — spreading them into one object would let dark overwrite light and leave the
 * guard blind to every light-theme colour. (It did, on the first run.)
 */
const TOKEN_HEXES = new Set(
  [BOARD_TOKENS, PAPER_TOKENS_LIGHT, PAPER_TOKENS_DARK]
    .flatMap((group) => Object.values<string>(group))
    .map((hex) => hex.toLowerCase()),
);
/** Names only — identical in both themes, so a merged object is correct here. */
const TOKEN_NAMES = new Set([
  ...Object.keys(BOARD_TOKENS),
  ...Object.keys(PAPER_TOKENS_LIGHT),
  ...Object.keys(PAPER_TOKENS_DARK),
]);

/** `#f4f1e8` -> `244,241,232`, so an `rgba()` derivation can be matched by its RGB triple. */
const TOKEN_TRIPLES = new Set(
  [...TOKEN_HEXES].map((hex) => {
    const n = Number.parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 0xff},${(n >> 8) & 0xff},${n & 0xff}`;
  }),
);

const HEX = /#[0-9a-f]{6}\b/gi;
/** Both `rgba(242, 239, 230, 0.14)` and the space/slash form `rgb(29 41 37 / 0.06)`. */
const FUNCTIONAL = /rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/][^)]*)?\)/gi;

function unknownColoursIn(source: string): string[] {
  const unknown: string[] = [];
  for (const match of source.matchAll(HEX)) {
    if (!TOKEN_HEXES.has(match[0].toLowerCase())) unknown.push(match[0]);
  }
  for (const [literal, r, g, b] of source.matchAll(FUNCTIONAL)) {
    if (!TOKEN_TRIPLES.has(`${Number(r)},${Number(g)},${Number(b)}`)) unknown.push(literal);
  }
  return unknown;
}

/**
 * The `{ … }` body of a block, matched by an ANCHORED header so `:root` is never confused with the
 * `:root` inside `@custom-variant dark`'s `&:where(:root[data-theme="dark"])` selector — which is
 * exactly what a plain `indexOf` did on the first run.
 */
function blockBody(css: string, header: RegExp): string {
  const match = header.exec(css);
  expect(match, `${header} not found`).not.toBeNull();
  const open = css.indexOf("{", match?.index ?? 0);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`${header} is unbalanced`);
}

/** `:root` minus its nested `@variant dark` block, so light and dark are asserted separately. */
function themeBodies(css: string): { light: string; dark: string } {
  const root = blockBody(css, /^:root\s*\{/m);
  const dark = blockBody(root, /^\s*@variant\s+dark\s*\{/m);
  return { light: root.replace(dark, ""), dark };
}

describe("tokens.css is the generated-by-hand twin of tokens.ts", () => {
  const css = () => read(APP, "tokens.css");

  it("the light :root block declares every paper and board value", () => {
    const { light } = themeBodies(css());
    for (const [name, value] of Object.entries({ ...PAPER_TOKENS_LIGHT, ...BOARD_TOKENS })) {
      expect(light, `:root ${name}`).toContain(`${name}: ${value};`);
    }
  });

  it("the @variant dark block declares every dark paper value", () => {
    const { dark } = themeBodies(css());
    for (const [name, value] of Object.entries(PAPER_TOKENS_DARK)) {
      expect(dark, `@variant dark ${name}`).toContain(`${name}: ${value};`);
    }
  });

  /** The point of splitting the bodies: a dark value sitting in the light block must fail. */
  it("keeps the themes apart", () => {
    const { light } = themeBodies(css());
    expect(light).not.toContain(PAPER_TOKENS_DARK["--bg"]);
  });

  it("declares no colour that is not a token", () => {
    expect(unknownColoursIn(css())).toEqual([]);
  });

  /** The reverse direction: an orphan variable left behind by a rename. */
  it("declares no board or paper custom property that tokens.ts does not define", () => {
    const declared = [...css().matchAll(/^\s*(--[a-z0-9-]+):/gim)].map((m) => m[1]);
    const motionOrScale = /^--(dur|ease|board-font)/;
    expect(
      declared.filter((name) => name && !TOKEN_NAMES.has(name) && !motionOrScale.test(name)),
    ).toEqual([]);
  });
});

describe("the consumers that cannot import", () => {
  it("icon.svg is drawn only in token colours", () => {
    expect(unknownColoursIn(read(APP, "icon.svg"))).toEqual([]);
  });

  it.each(["boneyard.config.json", "src/bones/registry.ts"])(
    "%s uses only token colours or alpha derivations of them",
    (file) => {
      expect(unknownColoursIn(read(WEB_SRC, "..", file))).toEqual([]);
    },
  );

  /**
   * `apps/api` cannot import from `apps/web`, and its visual prompt hardcodes both the variable
   * names and what each colour MEANS. Re-hue or rename a token and the prompt silently keeps
   * telling the model the old story, so both halves are asserted.
   */
  it("the API visual prompt still agrees about the board's names and roles", () => {
    const prompt = read(
      WEB_SRC,
      "..",
      "..",
      "..",
      "apps/api/src/services/teacher/prompts/visual.ts",
    );
    for (const name of Object.keys(BOARD_TOKENS)) {
      if (name === "--board-frame") continue; // frame is chrome; the prompt never draws it
      expect(prompt, name).toContain(name);
    }
    for (const role of Object.values(BOARD_ROLES)) {
      expect(prompt, role).toContain(role);
    }
  });
});

/**
 * `sandboxDocument.ts` imports the tokens now, so comparing its constant against them would be
 * tautological. What is worth asserting is the WIRING — that the document the board actually loads
 * carries every token value. That is the assertion whose absence let six colours drift.
 */
describe("the built sandbox document", () => {
  it("carries every board token value into the frame", async () => {
    const { buildSandboxDocument } = await import("../visual-runtime/sandboxDocument");
    const doc = buildSandboxDocument({
      html: "<svg viewBox='0 0 16 10'></svg>",
      kind: "svg",
      threeUrl: "https://example.test/three.js",
    });

    for (const [name, value] of Object.entries(BOARD_TOKENS)) {
      expect(doc, `${name} reached the frame`).toContain(`${name}:${value}`);
    }
  });
});

describe("the whole of apps/web/src", () => {
  it("contains no colour literal outside tokens.ts", async () => {
    const { globSync } = await import("node:fs");
    // globSync yields `design\tokens.ts` on Windows, so compare on normalised separators.
    const files = globSync("**/*.{ts,tsx,css,svg}", { cwd: WEB_SRC })
      .map((file) => String(file).replaceAll("\\", "/"))
      .filter((file) => file !== "design/tokens.ts")
      .filter((file) => !/\.test\.(ts|tsx)$/.test(file));

    const offenders = files
      .map((file) => ({ file, unknown: unknownColoursIn(read(WEB_SRC, file)) }))
      .filter((entry) => entry.unknown.length > 0);

    expect(offenders).toEqual([]);
  });
});
