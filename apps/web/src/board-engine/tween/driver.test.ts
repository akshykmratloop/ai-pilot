import { describe, expect, it } from "vitest";
import { PAUSED_CLASS, REDUCED_MOTION_ON } from "./driver";
import { boardFor, opacityOf, start } from "./driver.testkit";

/** Scheduling, pausing and reduced motion. Cues, throws and orbit are in `driver.cues.test.ts`. */

const FADING = 'circ a 80 50 6 "A"\nfade a ~1';

describe("the frame loop", () => {
  it("writes t=0 on the first frame, so a fade begins invisible rather than part way through", () => {
    const board = boardFor(FADING);
    start(board);
    expect(opacityOf(board, "a")).toBeNull();
    expect(board.frame(0)).toBe(1);
    expect(opacityOf(board, "a")).toBe("0");
  });

  it("advances by the gap between frames, not by the absolute timestamp", () => {
    // The first timestamp a real rAF hands over is the page's own elapsed time, which can be any
    // number at all — taking it as elapsed would start every board mid-animation.
    const board = boardFor(FADING);
    start(board);
    board.frame(9_000);
    expect(opacityOf(board, "a")).toBe("0");
    board.frame(9_500);
    expect(opacityOf(board, "a")).toBe("0.5");
  });

  it("stops asking for frames once every verb has finished", () => {
    const board = boardFor(FADING);
    start(board);
    board.frame(0);
    expect(board.isRunning()).toBe(true);
    board.frame(1_000);
    expect(opacityOf(board, "a")).toBe("1");
    expect(board.isRunning()).toBe(false);
  });

  it("keeps the last frame it wrote after it stops", () => {
    const board = boardFor(FADING);
    start(board);
    board.frame(0);
    board.frame(1_000);
    expect(board.frame(2_000)).toBe(0);
    expect(opacityOf(board, "a")).toBe("1");
  });

  it("asks for no frame at all when the scene has nothing this slice can animate", () => {
    // `count` is deferred to slice 2d, so it has no writer — and a still picture is most scenes, so
    // a wasted callback per render is a cost worth not paying eight times a lesson.
    const board = boardFor('circ a 80 50 6 "A"\ncount a 0 10');
    expect(board.verbs).toHaveLength(1);
    start(board);
    expect(board.isRunning()).toBe(false);
    expect(board.frame(0)).toBe(0);
  });

  it("stops on demand, leaving no frame pending", () => {
    const board = boardFor(FADING);
    const clock = start(board);
    board.frame(0);
    clock.stop();
    expect(board.isRunning()).toBe(false);
    expect(board.frame(500)).toBe(0);
    expect(opacityOf(board, "a")).toBe("0");
  });
});

describe("pause", () => {
  it("starts paused when the board was already paused, which is a real sequence", () => {
    // `StageFrame.tsx` renders scenes while paused, so a clock built on a paused board must not
    // run. The flag is read off `<html>` at construction, which is where the host already wrote it.
    const board = boardFor(FADING);
    board.doc.documentElement.classList.add(PAUSED_CLASS);
    start(board);
    expect(board.isRunning()).toBe(false);
    expect(opacityOf(board, "a")).toBeNull();
  });

  it("resumes from where it stopped rather than jumping forward by the pause", () => {
    const board = boardFor(FADING);
    const clock = start(board);
    board.frame(0);
    clock.setPaused(true);
    expect(board.isRunning()).toBe(false);

    clock.setPaused(false);
    expect(board.isRunning()).toBe(true);
    // Five seconds of wall clock passed while paused; none of it is elapsed animation time.
    board.frame(5_000);
    expect(opacityOf(board, "a")).toBe("0");
    board.frame(5_500);
    expect(opacityOf(board, "a")).toBe("0.5");
  });

  it("ignores a pause it is already in, so a repeated message cannot drop a frame", () => {
    const board = boardFor(FADING);
    const clock = start(board);
    board.frame(0);
    clock.setPaused(false);
    expect(board.isRunning()).toBe(true);
  });
});

describe("reduced motion", () => {
  it("lands at the end state on the first frame, read off <html> at construction", () => {
    const board = boardFor(FADING);
    board.doc.documentElement.dataset.reducedMotion = REDUCED_MOTION_ON;
    start(board);
    board.frame(0);
    expect(opacityOf(board, "a")).toBe("1");
    expect(board.isRunning()).toBe(false);
  });

  it("keeps cue SEQUENCING while removing the motion", () => {
    // §8 asks for less motion, not less teaching: `@s1` and `@s2` must still happen in that order.
    const board = boardFor('circ a 80 50 6 "A"\ncirc b 20 50 6 "B"\n@s1\nfade a\n@s2\nfade b');
    board.doc.documentElement.dataset.reducedMotion = REDUCED_MOTION_ON;
    const clock = start(board);
    clock.cue(1);
    board.frame(0);
    expect(opacityOf(board, "a")).toBe("1");
    expect(opacityOf(board, "b")).toBeNull();

    clock.cue(2);
    board.frame(16);
    expect(opacityOf(board, "b")).toBe("1");
  });

  it("can be switched on mid-render and settles the board where it stands", () => {
    const board = boardFor(FADING);
    const clock = start(board);
    board.frame(0);
    clock.setReducedMotion(true);
    board.frame(100);
    expect(opacityOf(board, "a")).toBe("1");
  });
});
