import { afterEach, describe, expect, it, vi } from "vitest";
import { hasGesture, primeSpeech } from "./audioUnlock";

/**
 * The gesture gate (deviation D7).
 *
 * Three states, because the property is not universal and the three answers are not symmetric: a
 * wrong "false" puts a Start button in front of every student on a browser that can speak, while a
 * wrong "true" costs a deep-linked lesson its sound until something else is clicked.
 */

const original = Object.getOwnPropertyDescriptor(navigator, "userActivation");

function userActivation(value: { hasBeenActive: boolean } | undefined): void {
  if (value === undefined) {
    Reflect.deleteProperty(navigator, "userActivation");
    return;
  }
  Object.defineProperty(navigator, "userActivation", { value, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "userActivation");
  if (original) Object.defineProperty(navigator, "userActivation", original);
  vi.restoreAllMocks();
});

describe("hasGesture", () => {
  /** jsdom is this case, which is why every existing auto-start test is unchanged by the gate. */
  it("treats a browser that does not report activation as active", () => {
    userActivation(undefined);
    expect(hasGesture()).toBe(true);
  });

  it("is false only when the browser says the document has never been interacted with", () => {
    userActivation({ hasBeenActive: false });
    expect(hasGesture()).toBe(false);
  });

  /**
   * Sticky activation, which is the whole reason this property was chosen: the launcher reaches the
   * classroom by a same-document soft navigation (`router.push`), so the click that started the
   * lesson is still counted once the classroom renders.
   */
  it("is true once the document has been interacted with", () => {
    userActivation({ hasBeenActive: true });
    expect(hasGesture()).toBe(true);
  });
});

describe("primeSpeech", () => {
  it("does not throw when the browser has no speech synthesis at all", () => {
    expect(() => primeSpeech()).not.toThrow();
  });
});
