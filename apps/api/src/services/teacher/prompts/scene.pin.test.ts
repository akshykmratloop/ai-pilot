import { describe, expect, it } from "vitest";
import { COMMANDS, PLAIN_VERBS, VERBS } from "../../../../../web/src/board-engine/commandTable";
import { DRAWN_PRESETS } from "../../../../../web/src/board-engine/presets";
import { PALETTE_LETTERS } from "../../../../../web/src/board-engine/presets/types";
import { drawsCommand } from "../../../../../web/src/board-engine/renderers/svg";
import { BOUNDS, CAPS } from "../../../../../web/src/board-engine/sceneGraph";
import { isIdToken } from "../../../../../web/src/board-engine/tokens";
import {
  COLOUR_LETTERS,
  DRAWN_COMMANDS,
  EXAMPLE_DRAWN,
  EXAMPLE_SKIPPED,
  SCENE_SYSTEM,
  TAUGHT_VERBS,
  VERB_TABLE,
} from "./scene";

/**
 * The producer's contract, pinned to the consumer's, by VALUE IMPORT.
 *
 * Slice 3's browser run found two silent blank boards, both the same shape: two validators
 * describing the same thing, never compared. 1 502 unit tests could not see either, because each
 * side's suite asserted only its own half. This file is that comparison for the prompt, and the
 * engine's constants are imported rather than grepped — `commandTable.ts`, `sceneGraph.ts`,
 * `tokens.ts` and `presets/*` are dependency-free TypeScript, so a value import is possible and a
 * text scrape would only ever prove that a regex still matched.
 *
 * Every extracted set is asserted NON-EMPTY before it is compared. An empty set passes a subset
 * check and passes a `toEqual` against another empty set, so without that guard a pin silently
 * stops pinning — which is the failure mode every earlier slice's review caught.
 */
/** `PLAIN_VERBS` is a `const` tuple, so it needs widening before anything is looked up in it. */
const PLAIN: readonly string[] = PLAIN_VERBS;

describe("scene prompt pins", () => {
  it("teaches exactly the commands this renderer draws, in both directions", () => {
    const drawn = [...COMMANDS.keys()].filter((command) => drawsCommand(command));

    expect(drawn.length).toBeGreaterThan(0);
    expect(DRAWN_COMMANDS.length).toBeGreaterThan(0);
    // Equality, not subset: an omitted command is a wasted capability, and a taught one the
    // renderer skips is a region of board that stays blank while the scene parses cleanly.
    expect([...DRAWN_COMMANDS].sort()).toEqual([...drawn].sort());
  });

  it("puts every taught command in the prompt text, so the export cannot drift from it", () => {
    for (const command of DRAWN_COMMANDS) {
      expect(SCENE_SYSTEM).toContain(`\n${command} <id>`);
    }
  });

  it("teaches only verbs the engine knows, and omits exactly the one it cannot draw", () => {
    expect(TAUGHT_VERBS.length).toBeGreaterThan(0);
    expect(TAUGHT_VERBS.filter((verb) => !VERBS.has(verb))).toEqual([]);

    // Stated rather than left as a subset: `flow` highlights a path through a LAYOUT node, and
    // layouts land in 1.8b, so teaching it would buy a line the renderer skips. Every other verb
    // the engine knows is taught, and this fails the day 1.8b makes `flow` drawable.
    expect([...VERBS.keys()].filter((verb) => !TAUGHT_VERBS.includes(verb))).toEqual(["flow"]);
  });

  it("puts all ten argument-free verbs on one line and the other four at line starts", () => {
    const plainLine = SCENE_SYSTEM.split("\n").find((line) =>
      line.startsWith("these take no arguments:"),
    );
    expect(plainLine).toBeDefined();
    const onThatLine = (plainLine ?? "").split(/\s+/).filter((word) => PLAIN.includes(word));
    expect([...onThatLine].sort()).toEqual([...PLAIN].sort());

    for (const verb of TAUGHT_VERBS.filter((v) => !PLAIN.includes(v))) {
      expect(SCENE_SYSTEM).toContain(`\n${verb} <id>`);
    }
  });

  /**
   * Every argument row carries exactly the slots the engine parses, counted from `VERBS`.
   *
   * A row with the wrong number of slots is the worst kind of prompt bug: the model writes a line
   * the arity check rejects, `commands.ts` reports `bad_args`, and the verb silently does nothing
   * while the picture still draws — so the board looks finished and does not move.
   */
  it("teaches each argument verb with as many slots as the engine parses", () => {
    expect(VERB_TABLE.length).toBeGreaterThan(0);
    for (const [verb, row] of VERB_TABLE) {
      const spec = VERBS.get(verb);
      expect(spec, verb).toBeDefined();
      // The row counts the target too, which `required` does not, hence the +1.
      const taught = row
        .split(/\s+/)
        .filter((slot) => slot.startsWith("<") || slot.startsWith("["));
      expect(taught.length, `${verb} teaches "${row}"`).toBe((spec?.required ?? 0) + 1);
    }
  });

  /**
   * `move` is taught as a delta, and the renderer writes one.
   *
   * §3.1 writes `move(x y)` and the engine's `[N, N]` slots disambiguate neither, so the two
   * descriptions of this verb could disagree without any test noticing — the defect shape slice 3
   * found twice. The engine half is asserted where a DOM exists (`tween/verbs.test.ts` applies
   * `move` with `[12, -4]` to a node at (80, 50) and expects `translate(12 -4)`, which is a delta
   * and not a destination); this half holds the prompt to the same reading.
   */
  it("teaches move as a delta, which is what the renderer applies", () => {
    const row = VERB_TABLE.find(([verb]) => verb === "move")?.[1];
    expect(row).toBe("<id> <dx> <dy>");
    expect(SCENE_SYSTEM).toContain("\nmove <id> <dx> <dy>");
    expect(SCENE_SYSTEM).not.toContain("move <id> <x> <y>");
  });

  /** `orbit`'s centre is optional in the grammar AND consumed by the renderer, so it is taught. */
  it("teaches orbit's optional centre, which the renderer turns the node about", () => {
    expect(VERBS.get("orbit")?.optionalRef).toBe(true);
    expect(VERB_TABLE.find(([verb]) => verb === "orbit")?.[1]).toContain("[centre-id]");
  });

  it("teaches exactly the palette letters the presets define", () => {
    expect(COLOUR_LETTERS.length).toBeGreaterThan(0);
    expect(COLOUR_LETTERS).toEqual([...PALETTE_LETTERS]);
    for (const letter of COLOUR_LETTERS) {
      expect(SCENE_SYSTEM).toContain(`\n${letter}  `);
    }
  });

  it("teaches the id length the tokenizer actually accepts", () => {
    expect(CAPS.id).toBe(12);
    expect(SCENE_SYSTEM).toContain(`${CAPS.id} characters at most`);

    // The number is only worth pinning if one more character really is rejected. An id over the
    // cap makes `isIdToken` fail, which makes the parser skip the WHOLE line — silently, by design.
    expect(isIdToken("a".repeat(CAPS.id))).toBe(true);
    expect(isIdToken("a".repeat(CAPS.id + 1))).toBe(false);
    // The example the prompt offers as "too long" must be exactly that, or it teaches nothing.
    expect(SCENE_SYSTEM).toContain("photosynthesis_step");
    expect(isIdToken("photosynthesis_step")).toBe(false);
    // And the four ids the prompt offers as good must all pass.
    for (const id of ["sun", "leaf2", "co2", "water_in"]) {
      expect(isIdToken(id)).toBe(true);
    }
  });

  it("teaches the engine's caps and canvas, not numbers of its own", () => {
    expect(SCENE_SYSTEM).toContain(`${BOUNDS.canvasWidth} by ${BOUNDS.canvasHeight} units`);
    expect(SCENE_SYSTEM).toContain(`At most ${CAPS.objects2d} objects and ${CAPS.verbs} verbs`);
    expect(SCENE_SYSTEM).toContain(`at most ${CAPS.label} characters`);
    expect(SCENE_SYSTEM).toContain(`path data at most ${CAPS.path}`);
    expect(SCENE_SYSTEM).toContain(`up to ${CAPS.maxSentenceCue}`);
  });

  /**
   * The two worked scenes are only a lesson if their premises hold. The prefix deliberately does
   * not enumerate the drawn presets — `scenePrompt` dictates the whole `S` line — so this is where
   * the preset pin lives instead, and it is sharper than a list: the example that is shown as fully
   * drawn must use a preset the board can style, and the counter-example must use one it cannot.
   */
  it("keeps the worked example drawable and the counter-example not", () => {
    const drawn = DRAWN_PRESETS.map((preset) => preset.id);
    expect(drawn.length).toBeGreaterThan(0);

    expect(EXAMPLE_DRAWN.startsWith("S flat_vector ")).toBe(true);
    expect(drawn).toContain("flat_vector");

    expect(EXAMPLE_SKIPPED.startsWith("S data_viz ")).toBe(true);
    expect(drawn).not.toContain("data_viz");
    // `chart` is the line the counter-example exists to show being skipped.
    expect(EXAMPLE_SKIPPED).toContain("chart rain bar");
    expect(DRAWN_COMMANDS).not.toContain("chart");
  });

  it("uses only drawable commands in the worked example", () => {
    const commands = EXAMPLE_DRAWN.split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("@") && !line.startsWith("S "))
      .map((line) => line.split(" ")[0] ?? "");

    expect(commands.length).toBeGreaterThan(0);
    const undrawable = commands.filter(
      (command) => !DRAWN_COMMANDS.includes(command) && !TAUGHT_VERBS.includes(command),
    );
    expect(undrawable).toEqual([]);
  });
});
