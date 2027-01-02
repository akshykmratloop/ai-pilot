import { MAX_SCENE_TEXT_CHARS, type LangCode, type StyleId } from "@aipilot/protocol";
import { DRAWN_COMMANDS } from "./prompts/scene";

/**
 * The server-side check on a scene, deliberately NO stricter than the parser.
 *
 * `visualLint` exists because model-written HTML can reach for the network, storage and the parent
 * window; a scene can do none of those, because it is not code — the trusted engine is the only
 * thing that executes, and the sandbox and CSP are unchanged. So this file is not a security gate
 * and does not pretend to be one. It exists for exactly one failure the engine cannot recover from:
 * a scene with nothing drawable in it, which is K3's blank board arriving as a clean parse.
 *
 * Everything else the parser already survives, and a lint that rejected it would spend a PAID repair
 * call on something the board would have drawn. `parser.ts:59-60` trims every line and ignores blank
 * and `//` lines; a disagreeing `S` header is a `header_mismatch` repair, not a failure; a line with
 * a known command and malformed arguments is skipped as `malformed` while the rest of the scene
 * draws. A `^S <preset> <lang>$` first-line regex — the obvious first draft — fails on a leading
 * blank line, a ``` fence or CRLF, each of which the engine shrugs off.
 *
 * **What it cannot catch, stated rather than implied:** a scene whose every line parses and still
 * teaches nothing. That is the frame's R11 (wired in slice 3, consumed by `useSceneAudit`) and the
 * 1.8a gate's semantic rubric. A server-side lint claiming to judge the picture would be exactly
 * the vacuous criterion this slice's predecessors were repeatedly failed for.
 */

/**
 * Two, not one.
 *
 * One drawable line is not a blank board, so a floor of one would be the narrowly literal reading.
 * But §3.1's own rainfall scene is the counter-example this slice ships in the prompt precisely
 * because only its single `txt` line draws — and a board with one caption on it is the blank board
 * G5 and K3 are about, whatever the parser thinks. Two is also the highest floor that cannot reject
 * a legitimate scene: a thing and another thing is the smallest picture that explains anything.
 *
 * It judges no more than that. Whether two objects are the RIGHT two is the critic's question.
 */
const MIN_DRAWN_LINES = 2;

/** Trimmed, with what `parser.ts:60` ignores outright. */
function isIgnorable(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.length === 0 || trimmed.startsWith("//");
}

/**
 * The model's reply down to scene text, mirroring `extractHtml`.
 *
 * Leading blank and `//` lines are dropped rather than merely ignored, because the header's LINE
 * NUMBER is load-bearing: `entries.ts:69` reports a preset disagreement only when the `S` line is
 * line 1, while `state.preset = next.value` on line 67 applies the model's preset on ANY line. One
 * leading blank line is therefore the difference between a reported mismatch and a silent restyle.
 */
export function extractScene(raw: string): string {
  const fenced = /```(?:scene(?:script)?)?[ \t]*\n([\s\S]*?)```/i.exec(raw);
  const body = (fenced?.[1] ?? raw).replace(/\r\n?/g, "\n");
  const lines = body.split("\n");
  let start = 0;
  while (start < lines.length && isIgnorable(lines[start] ?? "")) start += 1;
  return lines.slice(start).join("\n").trimEnd();
}

/**
 * The first whitespace-delimited token, lower-cased.
 *
 * **Lower-cased, against the slice plan's own wording**, which said this rule is case-sensitive.
 * `commands.ts:49` does `head.value.toLowerCase()` before every lookup, so the engine draws `BOX 10
 * 10 20 20` exactly as it draws `box`. A case-sensitive count here would find zero drawn lines in an
 * upper-case scene, spend a repair call, and then reject a scene the board renders perfectly — the
 * same producer-and-consumer-disagree defect this slice's pin test exists to stop, arriving this
 * time through the plan rather than through the code.
 */
function commandOf(line: string): string {
  const [first = ""] = line.trim().split(/\s+/);
  return first.toLowerCase();
}

/**
 * Rewrites every `S` line to the producer's preset and language, or prepends one.
 *
 * Not politeness: `entries.ts:59-75` applies a recognised preset from the text and only REPORTS the
 * disagreement, with the comment that "the producer reconciles the two rather than the parser
 * picking a winner behind the control's back". This is that reconciliation. Without it a model that
 * writes `S doodle hi` under a `flat_vector` item makes the board draw doodle while
 * `BoardItem.style` — which `board.ts` promises is "what the classroom's style control reads" —
 * still says flat_vector, and the control displays a style that is not on screen.
 *
 * Every `S` line, not only the first: §3.1 allows `S <preset>` as a mid-scene restyle, this prompt
 * never teaches it, and a later one desyncs the control in the same way. Normalising costs nothing
 * and no repair; rejecting would cost a paid call for a scene the board draws.
 */
function normaliseHeaders(text: string, preset: StyleId, lang: LangCode): string {
  const header = `S ${preset} ${lang}`;
  let found = false;
  const lines = text.split("\n").map((line) => {
    if (commandOf(line) !== "s") return line;
    found = true;
    return header;
  });
  if (!found) lines.unshift(header);
  return lines.join("\n").trimEnd();
}

/** How many lines carry a command this renderer actually draws. */
export function countDrawnLines(text: string): number {
  let drawn = 0;
  for (const line of text.split("\n")) {
    if (isIgnorable(line)) continue;
    const command = commandOf(line);
    /* A cue alone opens a scope for the lines below it (`parser.ts:68-74`), and `@<sec>` is a cue
       just as much as `@s<N>` is — `cues.ts:22` is only "starts with @". Redundant for counting,
       since no cue token can equal a command name, and written anyway so the rule stays true if
       this ever grows a second job. */
    if (command.startsWith("@")) continue;
    if (DRAWN_COMMANDS.includes(command)) drawn += 1;
  }
  return drawn;
}

export interface SceneLintResult {
  /** The scene as it should be stored and sent: headers reconciled to the producer's fields. */
  text: string;
  /** Empty when the scene is worth drawing. Reaches the model through `sceneRepairPrompt`. */
  problems: string[];
}

export function lintScene(raw: string, preset: StyleId, lang: LangCode): SceneLintResult {
  if (raw.trim().length === 0) return { text: "", problems: ["output was empty"] };

  const text = normaliseHeaders(raw, preset, lang);
  if (text.length > MAX_SCENE_TEXT_CHARS) {
    return { text, problems: ["scene is too long; draw fewer things"] };
  }

  const drawn = countDrawnLines(text);
  if (drawn >= MIN_DRAWN_LINES) return { text, problems: [] };
  return {
    text,
    problems: [
      `only ${drawn} line(s) draw anything; the board would be blank. Use at least ${MIN_DRAWN_LINES} of: ${DRAWN_COMMANDS.join(", ")}`,
    ],
  };
}
