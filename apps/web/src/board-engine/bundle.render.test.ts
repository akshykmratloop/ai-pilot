import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The BUILT bundle draws a board — not the source, the artefact the frame actually loads.
 *
 * This file exists because of a gap the first run of `scene.spec.ts` with a moving fixture exposed:
 * `render.test.ts` proves the SOURCE renders, `bundle.test.ts` proves the BYTES load and stay inside
 * the budget, and nothing at all proved the built artefact renders. Those are three descriptions of
 * one thing, and this repo's recurring defect is two descriptions that never get compared.
 *
 * A bundler can break a working module graph without breaking either of the other two tests —
 * hoisting order, a temporal-dead-zone access between modules, a tree-shaken side effect — and the
 * symptom is a frame that loads, answers nothing, and leaves an empty board. That is indistinguishable
 * from "the scene never arrived", which is why it costs a browser run to find.
 *
 * Deliberately NOT a Playwright case: this needs no layout, no fonts and no real rAF, so it belongs
 * where it runs in two seconds. The browser still owns the question of whether a frame ever fires.
 */

const BUNDLE = join(import.meta.dirname, "../../public/vendor/board.iife.js");

interface BoardGlobal {
  parseScene: (
    input: { text: string; preset: string; lang: string },
    options: { complete: boolean; presets: Set<string>; langs: Set<string> },
  ) => { doc: unknown };
  render: (
    doc: Document,
    scene: unknown,
    options?: { preset?: string },
  ) => { root: SVGSVGElement; unrendered: unknown[]; verbs: unknown[]; enters: unknown[] };
}

/**
 * Loads the IIFE into THIS realm, so the document it is handed is a real one.
 *
 * `new Function` rather than `vm.runInContext`: a VM context has no DOM, and handing the engine a
 * document from another realm would make every `instanceof` inside it answer differently from the
 * browser. The bundle is a build artefact of this repo, not input.
 *
 * The global is RETURNED rather than read off `globalThis`, because esbuild's iife format emits a
 * top-level `var AriaBoard = …` — which inside a `Function` body is a function-local binding and
 * reaches no global at all. `bundle.test.ts` does not hit this because a `vm` context makes
 * top-level `var` a property of the sandbox; the first version of this file did, and spent a
 * diagnosis on it.
 */
function loadBundle(): BoardGlobal {
  const code = readFileSync(BUNDLE, "utf8");
  const board = new Function(`${code}\n;return AriaBoard;`)() as BoardGlobal | undefined;
  expect(board, "the bundle did not define AriaBoard").toBeDefined();
  return board as BoardGlobal;
}

const PRESETS = new Set(["flat_vector", "anim_2d"]);
const LANGS = new Set(["en", "hi"]);

describe("the built bundle", () => {
  it("parses and draws a scene with verbs and cues in it", () => {
    const board = loadBundle();
    const doc = document.implementation.createHTMLDocument("board");
    const parsed = board.parseScene(
      {
        text: [
          "S flat_vector en",
          "circ core 80 50 30",
          'box frame 20 20 120 60 "" d',
          'txt note 80 92 "placeholder"',
          "pulse core ~2 loop",
          "@s1",
          "hi frame",
        ].join("\n"),
        preset: "flat_vector",
        lang: "en",
      },
      { complete: true, presets: PRESETS, langs: LANGS },
    );

    const result = board.render(doc, parsed.doc, { preset: "flat_vector" });
    // The three shapes, drawn by the artefact rather than by the source.
    expect(result.root.querySelectorAll("svg > g > *").length).toBeGreaterThanOrEqual(3);
    expect(result.unrendered).toEqual([]);
    // Both verbs bound, and `note` — the one node with no verb — entered.
    expect(result.verbs).toHaveLength(2);
    expect(result.enters).toHaveLength(1);
  });
});
