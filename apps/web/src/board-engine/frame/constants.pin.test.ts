// @vitest-environment node
import { MAX_SCENE_TEXT_CHARS as PROTOCOL_SCENE_CAP } from "@aipilot/protocol";
import { describe, expect, it } from "vitest";
import {
  MAX_BRIDGE_MESSAGE_BYTES as PARENT_MESSAGE_CAP,
  MAX_SENTENCE_CUE as PARENT_CUE_CAP,
} from "@/visual-runtime/messages";
import { CAPS } from "../sceneGraph";
import { MAX_BRIDGE_MESSAGE_BYTES, MAX_SCENE_TEXT_CHARS } from "./validate";

/**
 * The frame's hardcoded bounds, pinned to the values they are copies of.
 *
 * The frame cannot import `@aipilot/protocol` — that would pull Zod into the bundle, which
 * `importHygiene.test.ts` forbids and `bundle.test.ts` measures. So the bounds are literals, which
 * is fine only while something proves they are still the right literals. This is that something,
 * and it is the pattern `design/tokens.drift.test.ts` already uses for the board palette.
 *
 * A node-environment test on purpose: it imports the parent's modules, which the frame's own code
 * must never do, and keeping that import out of the frame's jsdom test files keeps the boundary
 * legible.
 *
 * If one of these fails, do not "fix" it by editing the number here — the two sides would then
 * disagree about what a valid message is, and the larger side would accept messages the smaller
 * side drops, which is a silently broken board rather than an error.
 */
describe("the frame's copies of the parent's bounds", () => {
  it("bounds scene text at the protocol's figure", () => {
    expect(MAX_SCENE_TEXT_CHARS).toBe(PROTOCOL_SCENE_CAP);
  });

  it("bounds a message at the same size the parent does, in both directions", () => {
    expect(MAX_BRIDGE_MESSAGE_BYTES).toBe(PARENT_MESSAGE_CAP);
  });

  /**
   * The cue cap is the parent's copy, not the frame's: `validate.ts` imports `CAPS` directly, so
   * the only literal in play is in `messages.ts`, and this is what holds it to the engine's figure.
   * A parent that accepted a larger index would post cues the frame drops — a board that stops
   * responding to narration part way through a long step, in silence.
   */
  it("bounds a sentence cue at the engine's own cap", () => {
    expect(PARENT_CUE_CAP).toBe(CAPS.maxSentenceCue);
  });
});
