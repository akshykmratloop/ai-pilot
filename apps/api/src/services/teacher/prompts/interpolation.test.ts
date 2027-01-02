import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * The source-level half of `fencing.test.ts`, split out when the two together passed 200 lines.
 *
 * `fencing.test.ts` drives a fixed list of builders, so it cannot catch a prompt written next month.
 * This can: it reads every prompt module and requires each interpolated expression either to go
 * through `plain`/`fence` or to be named below with a reason. Adding an unwrapped value then has to
 * be a deliberate act, not an oversight. The two files are one guarantee in two halves — behaviour
 * there, reachability here — and neither is sufficient alone.
 */
const SAFE_INTERPOLATIONS: Readonly<Record<string, string>> = {
  level: "Level enum, not free text",
  "LEVEL_GUIDE[level]": "module constant keyed by the Level enum",
  "LANGUAGE_GUIDE[lang]": "module constant keyed by the LangCode enum",
  TEACHER_PERSONA: "module constant",
  SPOKEN_STYLE: "module constant",
  'fields.join(", ")': "STEP_FIELDS, a closed union of our own schema's field names",
  "step.visualKind": "VisualKind enum",
  "KIND_RULES[step.visualKind]": "module constant keyed by the VisualKind enum",
  "step.index + 1": "number",
  "s.index + 1": "number",
  label: "fence's own label, a literal at every call site",
  outline: "built one line above from plain(s.title)",
  taught: "built one line above from plain(title) over the taught steps",
  stepsWanted: "number",
  fromStepIndex: "number",
  recent: "built one line above from fence(student)/fence(teacher)",
  error: "assigned from plain(runtimeError.slice(...)) one line above",
  problem: "one of visualLint's fixed problem strings, never model or student text",
  // The style catalog. Every one of these is OUR data, not the student's and not the model's:
  // `choice` and `style` are validated against StyleIdSchema at the request boundary, and
  // `label`/`direction`/`bestFor` are English module constants in packages/protocol/src/styles.
  // A model CAN write a style id into a plan line, but `LessonStepSchema` parses it through the
  // enum first, so by the time it reaches a prompt it is one of 35 known literals.
  choice: "StyleChoice: 'auto' or one of 35 catalog ids, enum-validated",
  style: "StyleId, enum-validated; never free text",
  "record?.label.en ?? choice": "catalog label (module constant) or an enum-validated id",
  'record?.direction ?? ""': "catalog direction, an English module constant",
  "record.label.en": "catalog label, a module constant",
  'record.bestFor.join(", ")': "catalog topic hints, English module constants",
  // The picture-quality floor. All five are arithmetic over that module's own constants — there
  // is no path by which a student or a model can reach any of them.
  units: "number, derived from visual.ts's FONT_FLOOR_* constants",
  percent: "number, units/VIEWBOX_WIDTH formatted to 2 places",
  VIEWBOX_WIDTH: "module constant, a number",
  VIEWBOX_HEIGHT: "module constant, a number",
  THREE_DEVANAGARI: "module constant, English technique rules",
  "step.labels.length": "number; the labels themselves go through plain() one line below",
  // The pacing budget. Every value is PACING[level][lang] — our own table in
  // packages/protocol/src/pacing.ts, reached through two enum keys — so neither a student nor a
  // model can influence any of them, and `subject`/`plural` are chosen from shared.ts's literals.
  "caps.sentenceCap": "number from PACING[level][lang]",
  "caps.hardCap": "number from PACING[level][lang]",
  "caps.stepWords[0]": "number from PACING[level][lang]",
  "caps.stepWords[1]": "number from PACING[level][lang]",
  "caps.newTerms": "number from PACING[level][lang]",
  subject: "one of two English literals in shared.ts, chosen by the PaceUnit union",
  plural: "'' or 's', from caps.newTerms",
  // The SceneScript grammar (scene.ts). Every one of these is a constant of that module, and each
  // is pinned to the engine's own value by `scene.pin.test.ts` — a stronger guarantee than this list
  // gives, because it catches a WRONG number as well as an unsafe one. `lang` and `step.style` are
  // the only two that come from outside, and both are enum-validated at the request boundary.
  lang: "LangCode enum, not free text",
  "step.style": "StyleId, enum-validated at the request boundary; never free text",
  CANVAS_WIDTH: "module constant, pinned to BOUNDS.canvasWidth",
  CANVAS_HEIGHT: "module constant, pinned to BOUNDS.canvasHeight",
  ID_MAX: "module constant, pinned to CAPS.id",
  LABEL_MAX: "module constant, pinned to CAPS.label",
  PATH_MAX: "module constant, pinned to CAPS.path",
  OBJECT_MAX: "module constant, pinned to CAPS.objects2d",
  VERB_MAX: "module constant, pinned to CAPS.verbs",
  SENTENCE_CUE_MAX: "module constant, pinned to CAPS.maxSentenceCue",
  COMMAND_LINES: "rendered from COMMAND_TABLE, scene.ts's own literal rows",
  COLOUR_LINES: "rendered from COLOUR_TABLE, pinned to PALETTE_LETTERS",
  VERB_LINES: "rendered from VERB_TABLE, pinned to VERBS",
  PLAIN_VERB_LINE: "rendered from PLAIN_VERBS_TAUGHT, pinned to PLAIN_VERBS",
  ICON_NAMES: "module constant, the renderer's stencil names",
  EXAMPLE_DRAWN: "module constant, §3.1's worked scene verbatim",
  EXAMPLE_SKIPPED: "module constant, §3.1's counter-example verbatim",
  quoted: "built one line above from plain() over step.labels",
};

describe("prompt source", () => {
  const dir = dirname(fileURLToPath(import.meta.url));

  it("wraps every untrusted interpolation, or declares why it is safe", () => {
    const unwrapped: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".ts") || file.includes(".test.")) continue;
      const source = readFileSync(join(dir, file), "utf8");
      for (const match of source.matchAll(/\$\{([^{}]*)\}/g)) {
        const expression = match[1] ?? "";
        if (expression.includes("plain(") || expression.includes("fence(")) continue;
        if (expression in SAFE_INTERPOLATIONS) continue;
        unwrapped.push(`${file}: \${${expression}}`);
      }
    }
    expect(unwrapped).toEqual([]);
  });

  it("checks files that actually exist, so an empty pass is impossible", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.includes(".test."));
    expect(files.sort()).toEqual([
      "moderation.ts",
      "opener.ts",
      "planner.ts",
      "scene.ts",
      "shared.ts",
      "tutor.ts",
      "visual.ts",
    ]);
  });
});
