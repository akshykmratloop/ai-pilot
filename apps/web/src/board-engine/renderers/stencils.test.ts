// @vitest-environment node
import { describe, expect, it } from "vitest";
import { STENCILS } from "../commandTable";
import { STENCIL_NAMES, STENCIL_PATHS } from "./stencils";

/**
 * Thirteen hand-written paths are thirteen chances to ship an invisible or mis-scaled icon, and the
 * one thing a unit test can check is that each is well-formed and inside its box. Whether a stencil
 * is RECOGNISABLE is an aesthetic call, deferred to 1.8a's human spot-check of >= 20 scenes, which is
 * the right place for it.
 */

/** How many parameters each path command takes. */
const ARITY: ReadonlyMap<string, number> = new Map([
  ["M", 2],
  ["L", 2],
  ["C", 6],
  ["A", 7],
  ["Z", 0],
]);

/**
 * Which of a command's parameters are x/y POSITIONS, as opposed to radii, a rotation or a flag.
 *
 * This distinction is the whole reason the check is a walker rather than a regex. The first draft
 * pulled every number out of the path and asserted it was inside the box, which fails on an arc's
 * `0 1 0` flags and on the atom's `45` degree rotation — numbers that are not coordinates at all.
 * A test that cannot tell a flag from a coordinate is not checking the thing it claims to.
 */
const POSITIONS: ReadonlyMap<string, readonly number[]> = new Map([
  ["M", [0, 1]],
  ["L", [0, 1]],
  ["C", [0, 1, 2, 3, 4, 5]],
  ["A", [5, 6]],
  ["Z", []],
]);

interface Segment {
  command: string;
  params: number[];
}

/** Splits a path into commands and their parameter groups, repeating an implicit group. */
function segmentsOf(path: string): Segment[] {
  const tokens = path.match(/[MmLlCcAaZz]|-?\d+(?:\.\d+)?/g) ?? [];
  const segments: Segment[] = [];
  let index = 0;
  while (index < tokens.length) {
    const command = (tokens[index] ?? "").toUpperCase();
    index += 1;
    const arity = ARITY.get(command) ?? 0;
    if (arity === 0) {
      segments.push({ command, params: [] });
      continue;
    }
    do {
      segments.push({ command, params: tokens.slice(index, index + arity).map(Number) });
      index += arity;
    } while (index < tokens.length && !/[A-Za-z]/.test(tokens[index] ?? "x"));
  }
  return segments;
}

describe("the stencil set matches the grammar", () => {
  /** The parser accepts exactly these names, so a path missing here is a command that draws nothing. */
  it("covers every name commandTable accepts, and no others", () => {
    expect([...STENCIL_NAMES].sort()).toEqual([...STENCILS].sort());
  });

  it("has the thirteen §3.1 names", () => {
    expect(STENCIL_NAMES).toHaveLength(13);
  });

  /** A stencil name comes from the model, so the table may not answer a prototype key. */
  it.each(["__proto__", "constructor", "toString"])("does not resolve %s", (key) => {
    expect(STENCIL_PATHS.get(key)).toBeUndefined();
  });
});

describe.each(STENCIL_NAMES)("the %s stencil", (name) => {
  const path = STENCIL_PATHS.get(name) as string;

  it("is a non-empty path starting with a move", () => {
    expect(path.length).toBeGreaterThan(10);
    expect(path.startsWith("M ")).toBe(true);
  });

  /**
   * The box is the contract with the renderer: it places a stencil with
   * `translate(x y) scale(size)`, so a coordinate outside -0.5..0.5 draws outside the size the
   * model asked for — which at `ico sun 22 18 sun 14` means overlapping whatever is next to it.
   */
  /**
   * Endpoints and control points only. An arc's BULGE can leave the box while both its endpoints sit
   * inside it — finding that needs the arc's centre and its real bounding box, which is more
   * machinery than thirteen fixed paths justify. `drop` was exactly that case and is corrected in the
   * data with the arithmetic written beside it. Stated rather than implied: this check does not
   * prove a stencil is inside its box, it proves its declared points are.
   */
  it("keeps every declared point inside the unit box", () => {
    for (const { command, params } of segmentsOf(path)) {
      for (const slot of POSITIONS.get(command) ?? []) {
        const value = params[slot] ?? 0;
        expect(
          Math.abs(value),
          `${name}: ${command} param ${slot} is ${value}`,
        ).toBeLessThanOrEqual(0.5);
      }
    }
  });

  /**
   * An arc whose chord is longer than its diameter is scaled UP by the renderer (SVG 1.1 F.6.6), so
   * it would silently draw outside the size the model asked for. Two stencils were exactly on this
   * boundary when written.
   */
  it("keeps every arc's radii able to span its own chord", () => {
    let previous: [number, number] = [0, 0];
    for (const { command, params } of segmentsOf(path)) {
      const end: [number, number] = [
        params[(params.length - 2) as number] ?? previous[0],
        params[(params.length - 1) as number] ?? previous[1],
      ];
      if (command === "A") expectArcFits(params, previous, end, name);
      previous = end;
    }
  });

  /** A stray letter would make the renderer drop the rest of the path with no error. */
  it("uses only the path commands this file claims to use", () => {
    expect(path).toMatch(/^[MLCAZ0-9\s.,-]+$/);
  });

  it("parses into segments whose parameters are all finite", () => {
    const segments = segmentsOf(path);
    expect(segments.length).toBeGreaterThan(0);
    for (const { params } of segments) {
      for (const value of params) expect(Number.isFinite(value)).toBe(true);
    }
  });
});

/** Split out so the arc test stays inside the 40-line function cap. */
function expectArcFits(
  params: readonly number[],
  from: readonly [number, number],
  to: readonly [number, number],
  name: string,
): void {
  const [rx = 0, ry = 0] = params;
  const chord = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const span = 2 * Math.max(rx, ry);
  expect(span, `${name}: arc chord ${chord.toFixed(3)} exceeds ${span.toFixed(3)}`).toBeGreaterThan(
    chord - 1e-9,
  );
}
