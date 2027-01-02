import { describe, expect, it } from "vitest";
import {
  BoardItemSchema,
  HtmlVisualSchema,
  MAX_SCENE_TEXT_CHARS,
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
   * `body` is a two-member discriminated union since 1.8a. These cases are what stop the second
   * member from weakening the discriminator: a union that accepted a missing or unknown `format`
   * would make one member unreachable and route a scene into the HTML renderer.
   *
   * Note for anyone reading the history: the "unknown format" case below used `format: "scene"`
   * while scene was still unimplemented. That fixture still failed to parse after `SceneSchema`
   * landed — but for an entirely different reason (missing `version`/`preset`/`lang`/`rev`), so it
   * had stopped testing what its name claimed. It now uses a format that is genuinely not a member.
   */
  describe("the body discriminator", () => {
    it("accepts the html member", () => {
      expect(HtmlVisualSchema.safeParse(item().body).success).toBe(true);
    });

    it("rejects an unknown format rather than falling through to a real member", () => {
      const parsed = BoardItemSchema.safeParse(item({ body: { format: "hologram", text: "x" } }));
      expect(parsed.success).toBe(false);
    });

    it("rejects a body with no format at all", () => {
      const parsed = BoardItemSchema.safeParse(
        item({ body: { kind: "svg", html: "<svg></svg>" } }),
      );
      expect(parsed.success).toBe(false);
    });
  });

  /**
   * The scene body, and the invariant that keeps the classroom's style control honest.
   */
  describe("a scene body", () => {
    const scene = (over: Record<string, unknown> = {}) => ({
      format: "scene",
      version: 1,
      preset: "flat_vector",
      lang: "en",
      text: "S flat_vector en\nico sun 22 18 sun 14\n",
      rev: 0,
      ...over,
    });

    it("accepts a well-formed scene whose preset and language match the item", () => {
      expect(BoardItemSchema.safeParse(item({ body: scene() })).success).toBe(true);
    });

    it.each([
      ["a missing version", { version: undefined }],
      ["a future version", { version: 2 }],
      ["an unknown preset", { preset: "interpretive_dance" }],
      ["an unknown language", { lang: "fr" }],
      ["empty text", { text: "" }],
      ["text past the cap", { text: "x".repeat(MAX_SCENE_TEXT_CHARS + 1) }],
      ["a negative rev", { rev: -1 }],
      ["a fractional rev", { rev: 0.5 }],
    ])("rejects %s", (_name, over) => {
      expect(BoardItemSchema.safeParse(item({ body: scene(over) })).success).toBe(false);
    });

    it("holds the text cap itself, so exactly the cap is legal", () => {
      const body = scene({ text: "x".repeat(MAX_SCENE_TEXT_CHARS) });
      expect(BoardItemSchema.safeParse(item({ body })).success).toBe(true);
    });

    /**
     * The duplication guard. `board.ts` promises `style` is "what the classroom's style control
     * reads"; a body drawn in one preset under an item labelled another makes that control display
     * a style that is not on the board. The sandbox gets the body, the control reads the item, and
     * nothing else would notice they had drifted apart.
     */
    it("rejects a scene whose preset disagrees with the item style", () => {
      const parsed = BoardItemSchema.safeParse(
        item({ style: "doodle", body: scene({ preset: "flat_vector" }) }),
      );
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.path).toEqual(["body", "preset"]);
    });

    it("rejects a scene whose language disagrees with the item language", () => {
      const parsed = BoardItemSchema.safeParse(item({ lang: "hi", body: scene({ lang: "en" }) }));
      expect(parsed.success).toBe(false);
      expect(parsed.error?.issues[0]?.path).toEqual(["body", "lang"]);
    });

    it("accepts the matching pair in the other language too", () => {
      const parsed = BoardItemSchema.safeParse(
        item({ lang: "hi", style: "doodle", body: scene({ lang: "hi", preset: "doodle" }) }),
      );
      expect(parsed.success).toBe(true);
    });

    /** The html body has no preset/lang of its own, so the guard must not fire on it. */
    it("leaves an html body alone, whatever the item style says", () => {
      expect(BoardItemSchema.safeParse(item({ style: "doodle", lang: "hi" })).success).toBe(true);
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
