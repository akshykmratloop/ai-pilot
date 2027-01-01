import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetLesson, matchesLesson, recallLesson, rememberLesson } from "./resume";

/**
 * The sessionStorage seam a resume is built on (K8, task 1.12).
 *
 * **The first group is the C2 regression test**: the plan review found that the original design
 * forgot the lesson from `ClassroomScreen`'s start-effect cleanup, which runs on EVERY real
 * browser load — the gesture gate flips and the effect re-runs — so the key was wiped before the
 * Start press and resume could never have fired at all. `reset()` must not touch this module.
 */

const POINT = {
  lessonId: "550e8400-e29b-41d4-a716-446655440000",
  step: 2,
  topic: "Photosynthesis",
  level: "primary" as const,
};

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("remembering a class", () => {
  it("comes back exactly as it was stored", () => {
    rememberLesson(POINT);
    expect(recallLesson()).toEqual(POINT);
  });

  it("is gone once forgotten", () => {
    rememberLesson(POINT);
    forgetLesson();
    expect(recallLesson()).toBeNull();
  });

  it("is nothing at all when nothing was ever stored", () => {
    expect(recallLesson()).toBeNull();
  });
});

describe("a stored value that cannot be trusted", () => {
  /** Another tab on the same origin writes this key, so it is untrusted input like any other. */
  it("is ignored when it is not JSON", () => {
    window.sessionStorage.setItem("aria.lesson", "{ not json");
    expect(recallLesson()).toBeNull();
  });

  it("is ignored when the schema refuses it", () => {
    window.sessionStorage.setItem("aria.lesson", JSON.stringify({ lessonId: "nope", step: 0 }));
    expect(recallLesson()).toBeNull();
  });

  it("is ignored when the id is not a uuid, so no request is built from it", () => {
    window.sessionStorage.setItem("aria.lesson", JSON.stringify({ ...POINT, lessonId: "1" }));
    expect(recallLesson()).toBeNull();
  });
});

describe("storage that throws", () => {
  /**
   * `sessionStorage` throws rather than returning null in a private window and with site data
   * blocked. A class that cannot be remembered must still be taught.
   */
  it("is survived on read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(recallLesson()).toBeNull();
  });

  it("is survived on write", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => rememberLesson(POINT)).not.toThrow();
  });

  it("is survived on remove", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => forgetLesson()).not.toThrow();
  });
});

describe("matching the class being asked for", () => {
  it("matches the same topic and level", () => {
    expect(matchesLesson(POINT, "Photosynthesis", "primary")).toBe(true);
  });

  it("does not match another topic, so a new topic is not answered with the old class", () => {
    expect(matchesLesson(POINT, "Gravity", "primary")).toBe(false);
  });

  it("does not match another level, because the words are written for an age", () => {
    expect(matchesLesson(POINT, "Photosynthesis", "senior")).toBe(false);
  });

  /**
   * The silent money bug this comparison exists to prevent. `plan_started.topic` comes back
   * through `boundedText`, which normalises to NFC, collapses whitespace and trims, while the
   * screen's prop is the raw URL value. Compared directly, any topic the sanitizer changes would
   * mismatch FOREVER and buy a new paid lesson on every single reload.
   */
  it("matches a topic the sanitizer collapsed, such as a double space", () => {
    expect(matchesLesson(POINT, "Photosynthesis", "primary")).toBe(true);
    const spaced = { ...POINT, topic: "How plants make food" };
    expect(matchesLesson(spaced, "How  plants   make food", "primary")).toBe(true);
    expect(matchesLesson(spaced, " How plants make food ", "primary")).toBe(true);
  });

  it("matches a Devanagari topic that arrived in a different normal form", () => {
    // 'क' + nukta composes to 'क़' under NFC; the URL can carry either.
    const stored = { ...POINT, topic: "क़िताब" };
    expect(matchesLesson(stored, "क़" + "िताब", "primary")).toBe(true);
  });
});
