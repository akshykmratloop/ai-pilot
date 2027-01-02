import { parseScene } from "../parser";
import { render, type RenderedNode, type RenderResult } from "../render";
import { startClock, type Clock, type DriverWindow } from "./driver";

/**
 * A rendered board whose animation frames the test runs by hand.
 *
 * jsdom supplies no `requestAnimationFrame` and no clock to drive one with, so every frame here is
 * requested by the driver and run at a timestamp the test chose. That is the only way scheduling is
 * observable at this layer; whether a real browser ever calls back is a Playwright question, as
 * slice 3 established for the frame itself.
 *
 * Shared by `driver.test.ts` and `driver.cues.test.ts` rather than duplicated, and a `.testkit.ts`
 * rather than a `.test.ts` so `domSafety.test.ts` and `importHygiene.test.ts` still scan it — they
 * exempt only `*.test.ts`, and a helper that could quietly reach a banned sink is exactly the file
 * that should not be exempt.
 */

const PRESETS = new Set(["flat_vector", "anim_2d"]);
const LANGS = new Set(["en", "hi"]);

export interface Board {
  doc: Document;
  win: DriverWindow;
  verbs: RenderResult["verbs"];
  enters: RenderResult["enters"];
  nodes: RenderResult["nodes"];
  /** Runs the pending frame at `now` ms and returns how many ran. */
  frame: (now: number) => number;
  /** True while the driver is still asking for frames. */
  isRunning: () => boolean;
  errors: string[];
}

export function boardFor(lines: string): Board {
  const doc = document.implementation.createHTMLDocument("board");
  const parsed = parseScene(
    { text: `S flat_vector en\n${lines}`, preset: "flat_vector", lang: "en" },
    { complete: true, presets: PRESETS, langs: LANGS },
  );
  const result = render(doc, parsed.doc, { preset: "flat_vector" });
  doc.body.appendChild(result.root);

  const frames = new Map<number, (time: number) => void>();
  let next = 1;
  const win: DriverWindow = {
    document: doc,
    requestAnimationFrame: (callback) => {
      const handle = next;
      next += 1;
      frames.set(handle, callback);
      return handle;
    },
    cancelAnimationFrame: (handle) => {
      frames.delete(handle);
    },
  };

  return {
    doc,
    win,
    verbs: result.verbs,
    enters: result.enters,
    nodes: result.nodes,
    frame: (now: number) => {
      // Drained before anything runs, so a tick that asks for the next frame does not run again
      // inside this call — which would be an unbounded loop rather than one frame.
      const pending = [...frames.values()];
      frames.clear();
      for (const callback of pending) callback(now);
      return pending.length;
    },
    isRunning: () => frames.size > 0,
    errors: [],
  };
}

/** Both lists, in the order `frame/client.ts` passes them, so the harness cannot flatter the clock. */
export function start(board: Board): Clock {
  return startClock(board.win, [...board.verbs, ...board.enters], (code) =>
    board.errors.push(code),
  );
}

export function nodeOf(board: Board, id: string): RenderedNode {
  const node = board.nodes.get(id);
  if (node === undefined) throw new Error(`no node "${id}" drew`);
  return node;
}

export function firstMark(board: Board, id: string): SVGElement {
  const [mark] = nodeOf(board, id).marks;
  if (mark === undefined) throw new Error(`node "${id}" drew no marks`);
  return mark;
}

export function opacityOf(board: Board, id: string): string | null {
  return firstMark(board, id).getAttribute("opacity");
}
