import { describe, expect, it } from "vitest";
import { RepairVisualRequestSchema, RestyleVisualRequestSchema } from "./index";

/**
 * The two boundaries of "draw this picture again".
 *
 * Their own file rather than more of `protocol.test.ts`, which was within a few lines of the
 * 200-line limit; a repair's own bounds stay there, beside the other request schemas.
 */

const VISUAL_ID = "9d4b7e10-2c3a-4f58-8b6d-1e5a7c9f0b21";

describe("RestyleVisualRequestSchema", () => {
  const VALID = { visualId: VISUAL_ID, style: "doodle" as const, origin: "plan" as const };

  /**
   * Its own schema rather than a field on the repair request, because that one requires an
   * `errorMessage` describing a crash a restyle does not have: nothing broke, the student just
   * wants a different look.
   */
  it("needs a picture, a real style and a servable origin", () => {
    expect(RestyleVisualRequestSchema.parse(VALID)).toEqual(VALID);
    expect(RestyleVisualRequestSchema.safeParse({ ...VALID, visualId: "not-a-uuid" }).success).toBe(
      false,
    );
    expect(RestyleVisualRequestSchema.safeParse({ ...VALID, style: "crayon" }).success).toBe(false);
    // A real origin in the catalog, but one no producer can serve — the same narrowing, and the
    // same reason, as the repair request's.
    expect(RestyleVisualRequestSchema.safeParse({ ...VALID, origin: "sketch" }).success).toBe(
      false,
    );
  });

  /** "auto" is a lesson-level choice: a single picture cannot be drawn "in auto". */
  it("refuses auto, which is a choice and not a style", () => {
    expect(RestyleVisualRequestSchema.safeParse({ ...VALID, style: "auto" }).success).toBe(false);
  });

  /** Unlike a repair's, this style is required: a restyle with no style asks for nothing. */
  it("requires the style it is named for", () => {
    expect(
      RestyleVisualRequestSchema.safeParse({ visualId: VISUAL_ID, origin: "plan" }).success,
    ).toBe(false);
  });
});

describe("a repair after a restyle", () => {
  const NAMED = {
    errorMessage: "ReferenceError: x",
    visualId: VISUAL_ID,
    origin: "plan" as const,
  };

  /**
   * Optional on purpose. A repair normally has no opinion about the look — the stored step
   * carries it — but a restyled picture's style lives only on the item, so without this field a
   * crash after a restyle comes back in the planner's original style instead of the chosen one.
   */
  it("may name the look the picture is actually in, and only a real one", () => {
    expect(RepairVisualRequestSchema.parse(NAMED).style).toBeUndefined();
    expect(RepairVisualRequestSchema.parse({ ...NAMED, style: "doodle" }).style).toBe("doodle");
    expect(RepairVisualRequestSchema.safeParse({ ...NAMED, style: "crayon" }).success).toBe(false);
    expect(RepairVisualRequestSchema.safeParse({ ...NAMED, style: "auto" }).success).toBe(false);
  });
});
