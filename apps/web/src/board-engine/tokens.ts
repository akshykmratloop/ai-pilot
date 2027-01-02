/**
 * One SceneScript line to typed tokens.
 *
 * The tokeniser deliberately does NOT decide what a bare word means. Grammar decision G8: `y`, `b`,
 * `d`, `g`, `r`, `o`, `p`, `k`, `w` and `m` are legal ids AND colour tokens, so `circ y 10 10 5`
 * declares a circle called `y` while `circ co2 10 10 5 y` ends in a colour. Only the command table
 * knows which slot is which, so every bare word leaves here as `word` and `commands.ts` reads it by
 * position. Guessing here would make `y` ambiguous everywhere instead of nowhere.
 */

import { isCueToken, parseCue } from "./cues";
import { BOUNDS, CAPS, type Cue } from "./sceneGraph";

export type Token =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "word"; value: string }
  | { kind: "option"; key: string; value: string }
  | { kind: "cue"; cue: Cue }
  | { kind: "delay"; seconds: number }
  | { kind: "duration"; seconds: number }
  | { kind: "loop" };

export type TokenizeFailure =
  | { code: "unterminated_string"; detail: string }
  | { code: "bad_cue"; detail: string }
  | { code: "bad_modifier"; detail: string };

export type TokenizeResult =
  { ok: true; tokens: Token[] } | { ok: false; failure: TokenizeFailure };

/** `^[a-z][a-z0-9_]{0,11}$` with an optional `.member` for child addressing (G2, G3). */
const ID = /^[a-z][a-z0-9_]{0,11}(\.[a-z0-9_]{1,12})?$/;

/** Strict, because the value reaches an SVG attribute later (G9). */
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The one-letter palette tokens of §3.1, plus `#hex`. */
const PALETTE = new Set(["w", "d", "y", "b", "g", "r", "o", "p", "k", "m"]);

export function isPaletteToken(value: string): boolean {
  return PALETTE.has(value) || HEX.test(value);
}

export function isIdToken(value: string): boolean {
  return ID.test(value);
}

/**
 * A leading `+` is the delay modifier, a leading `-` is a negative number (G7).
 *
 * Without that rule `+0.5` and `-0.5` tokenise the same way and a delay becomes a coordinate, which
 * silently moves the object instead of postponing it.
 */
function parseNumber(value: string): number | null {
  if (value.startsWith("+")) return null;
  if (!/^-?\d+(\.\d+)?$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSeconds(raw: string): number | null {
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds <= BOUNDS.time ? seconds : null;
}

/**
 * Classifies one already-split piece.
 *
 * Quoted pieces are handled by the caller, which is the only place that still knows a piece WAS
 * quoted — `"12"` must stay a string and not become the number 12.
 */
function classify(piece: string): Token | TokenizeFailure {
  if (isCueToken(piece)) {
    const cue = parseCue(piece);
    return cue === null ? { code: "bad_cue", detail: piece } : { kind: "cue", cue };
  }

  if (piece === "loop") return { kind: "loop" };

  if (piece.startsWith("+")) {
    const seconds = parseSeconds(piece.slice(1));
    return seconds === null ? { code: "bad_modifier", detail: piece } : { kind: "delay", seconds };
  }

  if (piece.startsWith("~")) {
    const seconds = parseSeconds(piece.slice(1));
    return seconds === null
      ? { code: "bad_modifier", detail: piece }
      : { kind: "duration", seconds };
  }

  const equals = piece.indexOf("=");
  if (equals > 0) {
    const key = piece.slice(0, equals);
    const value = piece.slice(equals + 1);
    // A `k=v` key is an identifier; `3=4` is not an option, it is a malformed number.
    if (/^[a-z][a-z0-9_]{0,15}$/.test(key) && value.length > 0 && value.length <= CAPS.id * 4) {
      return { kind: "option", key, value };
    }
    return { code: "bad_modifier", detail: piece };
  }

  const numeric = parseNumber(piece);
  if (numeric !== null) return { kind: "number", value: numeric };

  return { kind: "word", value: piece };
}

function isFailure(value: Token | TokenizeFailure): value is TokenizeFailure {
  return "code" in value;
}

/**
 * Tokenises one line. Quoted pieces become strings verbatim; everything else is classified.
 *
 * Quote tracking is done in `split` rather than here because a quoted piece can contain spaces, an
 * `=`, a `~` or a `+` — a Hindi caption may legitimately read `"तापमान ~40 डिग्री"`, and
 * classifying that as a duration modifier would drop the caption and animate nothing.
 */
export function tokenize(line: string): TokenizeResult {
  const pieces = split(line);
  if (pieces === null) {
    return { ok: false, failure: { code: "unterminated_string", detail: line } };
  }

  const tokens: Token[] = [];
  for (const { text, wasQuoted } of pieces) {
    if (wasQuoted) {
      tokens.push({ kind: "string", value: text });
      continue;
    }
    const token = classify(text);
    if (isFailure(token)) return { ok: false, failure: token };
    tokens.push(token);
  }
  return { ok: true, tokens };
}

interface Piece {
  text: string;
  wasQuoted: boolean;
}

/**
 * Splits on whitespace while keeping quoted runs whole, remembering which pieces arrived quoted.
 *
 * The flag is the point: `"12"` must stay the string "12" and not become the number 12, and an
 * empty `""` is a real (if useless) label rather than no token at all — which is why `sawQuote`
 * pushes a piece that `current.length` alone would drop.
 */
function split(line: string): Piece[] | null {
  const pieces: Piece[] = [];
  let current = "";
  let quoted = false;
  let sawQuote = false;

  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
      sawQuote = true;
      continue;
    }
    if (!quoted && /\s/.test(char)) {
      if (current.length > 0 || sawQuote) pieces.push({ text: current, wasQuoted: sawQuote });
      current = "";
      sawQuote = false;
      continue;
    }
    current += char;
  }

  if (quoted) return null;
  if (current.length > 0 || sawQuote) pieces.push({ text: current, wasQuoted: sawQuote });
  return pieces;
}
