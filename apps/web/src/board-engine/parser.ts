/**
 * A SceneScript document to a `SceneDoc`, tolerantly.
 *
 * "Tolerantly" is the whole contract: a bad line is skipped, never fatal (§3.1), because a picture
 * that is 90% right is still a lesson and a thrown parser is a blank board — which is what
 * requirement G5 forbids. Two counters come out of here and they are deliberately separate:
 * `skipped` holds lines that produced nothing, `repairs` holds lines that WERE executed after
 * something was fixed. Only `skipped` counts toward the 1.8a gate, so a truncated label cannot
 * inflate the number the engine is judged on.
 */

import { classifyLine } from "./commands";
import { addNode, addPatch, addVerb, applyHeader, setScope, skip, type State } from "./entries";
import { NO_CUE } from "./cues";
import type { ParseResult } from "./sceneGraph";
import { tokenize } from "./tokens";

export interface ParseOptions {
  /** False for a streaming prefix, which withholds a trailing partial line. */
  complete: boolean;
  presets: ReadonlySet<string>;
  langs: ReadonlySet<string>;
}

export interface SceneInput {
  text: string;
  preset: string;
  lang: string;
}

/**
 * Splits into executable lines, withholding a trailing partial one on a streaming prefix.
 *
 * §3.1's "executes only completed lines" is what stops a half-arrived `box a 1 2` from being drawn
 * at the wrong size and corrected a frame later. A chunk ending in `\n` has no partial tail; one
 * ending in `\r` DOES, because the `\n` of that CRLF pair has not arrived and the line is not yet
 * known to be finished. A withheld line is returned as `pending`, never as a skip.
 */
function splitLines(text: string, complete: boolean): { lines: string[]; pending: string | null } {
  const lines = text.split("\n");

  if (complete) {
    // Drop only the empty element a trailing newline leaves behind, not a real final line.
    if (lines[lines.length - 1] === "") lines.pop();
    return { lines, pending: null };
  }

  if (text.endsWith("\n")) {
    lines.pop();
    return { lines, pending: null };
  }

  const pending = lines.pop() ?? null;
  return { lines, pending };
}

/** Dispatches one line. Throws are caught by `parseScene`, never swallowed here. */
function dispatch(state: State, raw: string, line: number, scene: SceneInput, opts: ParseOptions) {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.startsWith("//")) return;

  const result = tokenize(trimmed);
  if (!result.ok) {
    skip(state, line, "malformed", result.failure.code, result.failure.detail);
    return;
  }

  // A cue ALONE on its line opens a scope for the lines that follow; trailing a verb it applies to
  // that line only (G15), which `entries.ts` reads from the modifiers.
  const [first] = result.tokens;
  if (result.tokens.length === 1 && first !== undefined && first.kind === "cue") {
    setScope(state, first.cue);
    return;
  }

  const kind = classifyLine(result.tokens);
  switch (kind.kind) {
    case "node":
      return addNode(state, result.tokens, line, kind.command, kind.spec);
    case "verb":
      return addVerb(state, result.tokens, line, kind.verb, kind.spec);
    case "patch":
      return kind.op === "s"
        ? applyHeader(state, result.tokens, line, scene.preset, opts.presets)
        : addPatch(state, result.tokens, line, kind.op);
    case "unknown":
      return skip(state, line, "unknown", "unknown_command", trimmed.split(/\s/)[0] ?? trimmed);
  }
}

function initialState(scene: SceneInput): State {
  return {
    entries: [],
    skipped: [],
    repairs: [],
    ids: new Map(),
    scope: NO_CUE,
    preset: scene.preset,
    caption: null,
    verbCount: 0,
  };
}

/**
 * The item's own preset and language come from the PRODUCER, not the model, so a value outside the
 * known sets is a producer bug rather than a bad line. Recorded on line 0 because there is no line
 * to blame, and the value is kept: the renderer's fallback chain is a better answer than refusing
 * to draw.
 */
function checkProducerFields(state: State, scene: SceneInput, opts: ParseOptions) {
  if (!opts.presets.has(scene.preset)) {
    state.repairs.push({
      line: 0,
      kind: "header_mismatch",
      detail: `unknown preset "${scene.preset}"`,
    });
  }
  if (!opts.langs.has(scene.lang)) {
    state.repairs.push({
      line: 0,
      kind: "header_mismatch",
      detail: `unknown lang "${scene.lang}"`,
    });
  }
}

/**
 * Parses a scene. Never throws.
 *
 * An exception from any single line is caught and recorded with `code: "exception"` rather than as
 * a plain `malformed`, because `malformed` blames the MODEL — and a bug in our own parser surfacing
 * as a model-adherence failure would corrupt the one number 1.8a is measured on. It is still
 * counted as a skip, so nothing is hidden.
 */
export function parseScene(scene: SceneInput, opts: ParseOptions): ParseResult {
  const { lines, pending } = splitLines(scene.text, opts.complete);
  const state = initialState(scene);
  checkProducerFields(state, scene, opts);

  for (const [offset, raw] of lines.entries()) {
    const line = offset + 1;
    try {
      dispatch(state, raw, line, scene, opts);
    } catch (error) {
      skip(state, line, "malformed", "exception", error instanceof Error ? error.name : "unknown");
    }
  }

  return {
    doc: {
      preset: state.preset,
      itemPreset: scene.preset,
      lang: scene.lang,
      caption: state.caption,
      entries: state.entries,
    },
    skipped: state.skipped,
    repairs: state.repairs,
    consumedLines: lines.length,
    pending,
  };
}
