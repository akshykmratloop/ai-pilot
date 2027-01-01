import { describe, expect, it } from "vitest";
import {
  BoardItemSchema,
  HtmlVisualSchema,
  MAX_STEP_INDEX,
  MAX_VISUAL_HTML_CHARS,
  VISUAL_ORIGINS,
  VisualOriginSchema,
} from "./index";

const ID = "3f8a1c20-5f1b-4a7e-9c2d-8b6e4f1a9d30";

const item = (over: Record<string, unknown> = {}) => ({
  visualId: ID,
  stepIndex: 0,
  origin: "plan",
  lang: "en",
  style: "flat_vector",
  body: { format: "html", kind: "svg", html: "<svg></svg>" },
  ...over,
});

describe("BoardItemSchema", () => {
  /**
   * `lang` is required because the sandbox document needs `<html lang>` and the Devanagari font
   * stack PER FRAME: after a mid-class switch the pictures drawn before it are still Hindi, and a
   * Hindi label shaped as English is requirement C3 failing silently.
   */
  it("requires the language the picture was drawn in", () => {
    const { lang, ...withoutLang } = item();
    expect(lang).toBe("en");
    expect(BoardItemSchema.safeParse(withoutLang).success).toBe(false);
    expect(BoardItemSchema.safeParse(item({ lang: "hi" })).success).toBe(true);
    expect(BoardItemSchema.safeParse(item({ lang: "fr" })).success).toBe(false);
  });

  it("accepts a plan-origin html picture", () => {
    const parsed = BoardItemSchema.safeParse(item());
    expect(parsed.success).toBe(true);
  });

  it("accepts every declared origin, so a stored item never needs a migration to name its source", () => {
    for (const origin of VISUAL_ORIGINS) {
      expect(BoardItemSchema.safeParse(item({ origin })).success).toBe(true);
    }
  });

  it.each([
    ["a non-uuid visualId", { visualId: "not-a-uuid" }],
    ["a missing visualId", { visualId: undefined }],
    ["an unknown origin", { origin: "telepathy" }],
    ["a negative stepIndex", { stepIndex: -1 }],
    ["a stepIndex above the ceiling", { stepIndex: MAX_STEP_INDEX + 1 }],
    ["a fractional stepIndex", { stepIndex: 1.5 }],
  ])("rejects %s", (_name, over) => {
    expect(BoardItemSchema.safeParse(item(over)).success).toBe(false);
  });

  it("holds the ceiling itself, so index 20 is legal and 21 is not", () => {
    expect(BoardItemSchema.safeParse(item({ stepIndex: MAX_STEP_INDEX })).success).toBe(true);
  });

  /**
   * `body` is a one-member discriminated union because 1.8a adds `SceneSchema` beside the HTML
   * one. These three cases are what stop that addition from quietly weakening the discriminator:
   * a union that accepted a missing or unknown `format` would make the second member unreachable
   * and route a scene into the HTML renderer.
   */
  describe("the body discriminator", () => {
    it("accepts the one member it has", () => {
      expect(HtmlVisualSchema.safeParse(item().body).success).toBe(true);
    });

    it("rejects an unknown format rather than falling through to the only member", () => {
      const parsed = BoardItemSchema.safeParse(item({ body: { format: "scene", text: "S flat" } }));
      expect(parsed.success).toBe(false);
    });

    it("rejects a body with no format at all", () => {
      const parsed = BoardItemSchema.safeParse(
        item({ body: { kind: "svg", html: "<svg></svg>" } }),
      );
      expect(parsed.success).toBe(false);
    });
  });

  it.each([
    ["an unknown visual kind", { kind: "hologram" }],
    ["empty html", { html: "" }],
    ["html past the cap", { html: "x".repeat(MAX_VISUAL_HTML_CHARS + 1) }],
  ])("rejects %s in the body", (_name, over) => {
    const body = { format: "html", kind: "svg", html: "<svg></svg>", ...over };
    expect(BoardItemSchema.safeParse(item({ body })).success).toBe(false);
  });
});

describe("VisualOriginSchema", () => {
  it("names plan and talk, the only two with a producer in 1.3b", () => {
    expect(VisualOriginSchema.safeParse("plan").success).toBe(true);
    expect(VisualOriginSchema.safeParse("talk").success).toBe(true);
  });
});
