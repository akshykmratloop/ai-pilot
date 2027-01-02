import { describe, expect, it } from "vitest";
import { boardFor, firstMark, opacityOf, start, type Board } from "./driver.testkit";

/** What the clock does with a host cue, with a verb that throws, and with a resolved orbit centre. */

describe("cues", () => {
  it("runs nothing until the cue arrives, and does not settle while waiting", () => {
    const board = boardFor('circ a 80 50 6 "A"\n@s1\nfade a ~1');
    start(board);
    board.frame(0);
    expect(opacityOf(board, "a")).toBeNull();
    expect(board.isRunning()).toBe(true);
  });

  it("starts the cued verb from the moment the cue arrived", () => {
    const board = boardFor('circ a 80 50 6 "A"\n@s1\nfade a ~1');
    const clock = start(board);
    board.frame(0);
    clock.cue(1);
    board.frame(500);
    expect(opacityOf(board, "a")).toBe("0.5");
  });

  it("catches up every earlier sentence, because narration does not wait for the picture", () => {
    // A scene that lands during sentence 2 must still play its `@s0` and `@s1` verbs; an
    // edge-triggered cue would leave them never running at all, on essentially every picture.
    const board = boardFor('circ a 80 50 6 "A"\ncirc b 20 50 6 "B"\n@s0\nfade a\n@s1\nfade b');
    const clock = start(board);
    clock.cue(2);
    board.frame(0);
    board.frame(600);
    expect(opacityOf(board, "a")).toBe("1");
    expect(opacityOf(board, "b")).toBe("1");
  });

  it("wakes a clock that had nothing left to do", () => {
    const board = boardFor('circ a 80 50 6 "A"\n@s3\nfade a ~1');
    const clock = start(board);
    board.frame(0);
    clock.cue(3);
    expect(board.isRunning()).toBe(true);
  });
});

describe("a verb that throws", () => {
  /** The host refusing a write is the realistic shape: the driver never sees why, only that it did. */
  function breakMark(board: Board, id: string): void {
    firstMark(board, id).setAttribute = () => {
      const failure = new Error("the host refused the write");
      failure.name = "BoomError";
      throw failure;
    };
  }

  it("stops itself and reports the code, instead of dying unheard inside rAF", () => {
    // `client.ts`'s own try/catch wraps `drawScene` only, so without this the board simply stops
    // moving with no message — a silent G5 breach introduced by making it move at all.
    const board = boardFor('circ a 80 50 6 "A"\nfade a ~1');
    const clock = start(board);
    breakMark(board, "a");
    board.frame(0);

    expect(board.errors).toEqual(["BoomError"]);
    expect(board.isRunning()).toBe(false);
    expect(board.frame(100)).toBe(0);
    // Stopped for good: a later cue must not restart a loop that is known to throw.
    clock.cue(1);
    expect(board.isRunning()).toBe(false);
    expect(board.errors).toHaveLength(1);
  });
});

describe("orbit", () => {
  const SOLAR = "circ sun 80 50 8\ncirc earth 120 50 4\norbit earth sun 40 1";

  /**
   * The centre `renderVerbs.ts` resolves is the centre the node turns about.
   *
   * Until the driver existed, `ResolvedVerb.about` had a producer and no consumer, and the writer
   * circled the node's own declared position instead: `orbit earth sun 40 1` put the earth at
   * x = 160 on the first frame — the far edge of the canvas — and never near the sun.
   */
  it("circles the node it was told to circle", () => {
    const board = boardFor(SOLAR);
    expect(board.verbs).toHaveLength(1);
    start(board);
    board.frame(0);
    expect(firstMark(board, "earth").getAttribute("transform")).toBe("translate(0 0)");
  });

  it("reaches the far side of that centre half a revolution later", () => {
    const board = boardFor(SOLAR);
    start(board);
    board.frame(0);
    // Half of the default 0.6 s duration at speed 1 is half a turn: 80 − 40 = 40, i.e. −80 of travel.
    board.frame(300);
    expect(firstMark(board, "earth").getAttribute("transform")).toBe("translate(-80 0)");
  });
});
