// @vitest-environment node
import { describe, expect, it } from "vitest";
import { COMMANDS, PLAIN_VERBS, VERBS } from "./commandTable";
import { checkNode, checkVerbSlots, classifyLine, partsOf } from "./commands";
import { tokenize, type Token } from "./tokens";

function tokensOf(line: string): Token[] {
  const result = tokenize(line);
  if (!result.ok) throw new Error(`${line} failed to tokenize: ${result.failure.code}`);
  return result.tokens;
}

/** Classifies, splits and arity-checks one line the way the parser will. */
function accepts(line: string): boolean {
  const tokens = tokensOf(line);
  const kind = classifyLine(tokens);
  if (kind.kind === "node") {
    return checkNode(tokens, kind.spec).ok;
  }
  if (kind.kind === "verb") {
    const { id, args } = partsOf(tokens, { hasId: undefined });
    return id !== null && checkVerbSlots(id, args, kind.spec).ok;
  }
  return false;
}

describe("classifyLine", () => {
  it.each([
    ["a shape", "box a 1 2 3 4", "node"],
    ["a layout", 'tree t "A|B"', "node"],
    ["a chart", 'chart c bar 1 2 3 4 "A:1"', "node"],
    ["a 3D object", "3d sph earth 0 0 0 4", "node"],
    ["a verb", "pulse leaf", "verb"],
    ["a patch", "mod a spin=1", "patch"],
    ["a restyle", "s doodle", "patch"],
    ["a deletion", "del a", "patch"],
    ["nonsense", "wobble a", "unknown"],
    ["a number first", "12 a", "unknown"],
  ])("reads %s as %s", (_name, line, expected) => {
    expect(classifyLine(tokensOf(line)).kind).toBe(expected);
  });

  /**
   * G1: `flow` is both a Layout command and a Verb, and the token after the id decides. Resolved on
   * the QUOTE FLAG rather than on "contains a pipe", because a one-node layout has no pipe.
   */
  describe("the flow ambiguity (G1)", () => {
    it.each([
      ["a quoted list makes it a layout", 'flow wc "Evaporation|Condensation"', "node"],
      ["a single quoted node is still a layout", 'flow wc "Start"', "node"],
      ["a colour token makes it the verb", "flow t1 y", "verb"],
      ["a bare id makes it the verb", "flow t1 wc", "verb"],
    ])("%s", (_name, line, expected) => {
      expect(classifyLine(tokensOf(line)).kind).toBe(expected);
    });
  });
});

describe("partsOf", () => {
  it("separates the id from the arguments", () => {
    const parts = partsOf(tokensOf('box a 1 2 3 4 "label" y'), { hasId: undefined });
    expect(parts.id).toBe("a");
    expect(parts.args).toHaveLength(6);
    expect(parts.keyword).toBeNull();
  });

  it("keeps modifiers out of the argument count", () => {
    const parts = partsOf(tokensOf("pulse leaf ~2 loop @s1"), { hasId: undefined });
    expect(parts.id).toBe("leaf");
    expect(parts.args).toHaveLength(0);
    expect(parts.modifiers).toHaveLength(3);
  });

  /**
   * `3d` is the one command whose id does not come first: §3.1 writes `3d sph <id> <x y z>`. Reading
   * the id from slot 0 would name every 3D object after its primitive, so every sphere in a scene
   * would collide on `sph`.
   */
  it("lifts the 3D primitive out before reading the id", () => {
    const spec = COMMANDS.get("3d");
    expect(spec).toBeDefined();
    const parts = partsOf(tokensOf("3d sph earth 0 0 0 4 b"), spec ?? {});
    expect(parts.keyword).toBe("sph");
    expect(parts.id).toBe("earth");
    expect(parts.args).toHaveLength(5);
  });

  it("reports no id for a command that has none", () => {
    expect(partsOf(tokensOf('cap "Water moves in a loop"'), { hasId: false }).id).toBeNull();
  });
});

describe("argument shapes, one case per command family", () => {
  it.each([
    ["box with w and h", "box a 1 2 3 4", true],
    ["box with an optional label and colour", 'box a 1 2 3 4 "x" y', true],
    ["box missing a number", "box a 1 2 3", false],
    ["box with too many arguments", 'box a 1 2 3 4 "x" y 9', false],
    ["circ with a single radius", "circ c 10 10 5", true],
    ["circ given four numbers", "circ c 10 10 5 5", false],
    ["line with four coordinates", "line l 0 0 10 10", true],
    ["arr between two ids", 'arr a1 sun leaf "light" y', true],
    ["arr from a coordinate pair", "arr a1 10,20 leaf", true],
    ["arr given a number", "arr a1 10 leaf", false],
    ["poly with repeating pairs", "poly p 1 2 3 4 5 6", true],
    ["txt with a size", 'txt n 10 10 "Hi" 5 y', true],
    ["txt with no text", "txt n 10 10", false],
    ["ico with a stencil", "ico s 22 18 sun 14", true],
    ["ico with a non-stencil word", "ico s 22 18 tractor 14", false],
    ["tex with latex", 'tex e 10 10 "E=mc^2"', true],
    ["a layout with bounds", 'grid g "A|B|C" 10 12 140 76', true],
    ["a layout with no list", "grid g", false],
    ["chart with a known kind", 'chart r bar 16 14 128 70 "Jun:160"', true],
    ["chart with an unknown kind", 'chart r spiral 16 14 128 70 "Jun:160"', false],
    ["sim with a named model", "sim s pendulum", true],
    ["sim with an invented model", "sim s wormhole", false],
    ["a 3D primitive", "3d sph earth 0 0 0 4", true],
    ["an unknown 3D primitive", "3d blob earth 0 0 0 4", false],
  ])("%s: %s", (_name, line, expected) => {
    expect(accepts(line)).toBe(expected);
  });
});

/**
 * G14: each verb has ONE explicit token sequence, because §3.1's paren notation is inconsistent
 * about whether the target is inside the parens. These are the sequences that replaced it.
 */
describe("verb argument sequences (G14)", () => {
  it("declares exactly the 15 verbs §3.1 lists", () => {
    expect(VERBS.size).toBe(15);
    expect(PLAIN_VERBS).toHaveLength(10);
  });

  it.each([
    ["a plain verb takes no argument", "pulse leaf", true],
    ["a plain verb given an argument", "pulse leaf 3", false],
    ["hi may address a child", "hi wc.0", true],
    ["move takes x and y", "move sun 10 20", true],
    ["move given one number", "move sun 10", false],
    ["count takes a and b", "count n 0 100", true],
    ["flow takes a colour", "flow t1 y", true],
    ["morph takes a node reference", "morph a b", true],
    ["morph given a number", "morph a 3", false],
  ])("%s: %s", (_name, line, expected) => {
    expect(accepts(line)).toBe(expected);
  });

  /**
   * The case the plan reviewer's MEDIUM was about. Under the generic reading that was removed,
   * `orbit moon earth 20 0.5` was malformed and `orbit moon 20 0.5` orbited nothing.
   */
  describe("orbit, which has two whole forms", () => {
    it.each([
      ["an explicit centre", "orbit moon earth 20 0.5", true],
      [
        "a defaulted centre, decidable because a centre-id is never a number",
        "orbit moon 20 0.5",
        true,
      ],
      ["the camera form with an axis", "orbit cam3 y 0.5", true],
      ["the camera form with a bad axis", "orbit cam3 w 0.5", false],
      ["an explicit centre but no speed", "orbit moon earth 20", false],
    ])("%s: %s", (_name, line, expected) => {
      expect(accepts(line)).toBe(expected);
    });
  });
});
