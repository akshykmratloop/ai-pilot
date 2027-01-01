import type { LangCode } from "@aipilot/protocol";
import { splitSentences } from "./sentences";
import { speechText } from "./spokenForm";
import { wordStarts } from "./wordClock";

/**
 * The markers a lesson may carry in its narration, and what becomes of them.
 *
 * | Marker              | Consumer                                                          |
 * | ------------------- | ----------------------------------------------------------------- |
 * | `[[pause:ms]]`      | the sequencer's gap after the sentence the marker follows           |
 * | `[[em:word]]`       | the caption's emphasis, on that word                                |
 * | `[[cue:name@word]]` | **no board consumer until task 1.8a** — resolved and surfaced only  |
 *
 * Markers are parsed and removed BEFORE the spoken form runs, because the spoken form rewrites
 * numbers into words: `[[pause:800]]` would otherwise reach the synthesiser as "pause आठ सौ".
 *
 * **Every anchor is a literal token, never a position.** The spoken form is lossy — it changes both
 * the characters and the word count — so a character offset taken from the written narration cannot
 * be carried into the string the synthesiser is given. A marker whose anchor word does not survive
 * the transform is DROPPED with its reason, never fired at a guessed position (requirement D3).
 *
 * This module is pure, which is what lets the awkward cases — a malformed marker, an absent anchor,
 * an absurd pause — be asserted directly instead of through a rendered classroom.
 */

/** A lesson cannot be stalled by a marker: this is the longest think pause in the pacing table. */
export const MAX_PAUSE_MS = 4_000;

/**
 * Syntax, deliberately narrow. A marker that does not match this shape is left in the text as
 * ordinary words — half-stripping it would be worse, and the sanitizer keeps brackets as text.
 * A marker that DOES match is always removed, even when its payload turns out to be unusable,
 * because the alternative is a synthesiser reading "bracket bracket pause colon" aloud.
 */
const MARKER = /\[\[(pause|em|cue):([^[\]]{1,64})\]\]/g;
const CUE_NAME = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export interface DroppedMark {
  readonly marker: string;
  readonly reason: string;
}

export interface ResolvedCue {
  readonly name: string;
  readonly sentence: number;
  readonly word: number;
}

export interface StepScript {
  /** The sentences to speak, exactly as the synthesiser will be given them. */
  readonly sentences: readonly string[];
  /**
   * The floor each sentence's following gap must clear, from its `[[pause:]]` marker; 0 unmarked.
   *
   * A floor rather than a duration, because the gap itself is the pacing table's to decide and the
   * student's speed to scale. This module knows nothing about either.
   */
  readonly pauseFloorMs: readonly number[];
  /** Which sentences end by asking something, and so earn the level's think pause. */
  readonly asksQuestion: readonly boolean[];
  /** Word indexes to emphasise, per sentence, parallel to `sentences`. */
  readonly emphasis: ReadonlyArray<readonly number[]>;
  readonly cues: readonly ResolvedCue[];
  /** Markers that were removed but could not be placed, and why. Read by tests and by task 1.8a. */
  readonly dropped: readonly DroppedMark[];
}

interface Mark {
  readonly kind: "pause" | "em" | "cue";
  readonly marker: string;
  /** The word this marker attaches to, as written. `null` when the marker opened the narration. */
  readonly anchor: string | null;
  readonly ms: number;
  readonly name: string;
}

/** Compare words by their letters and digits, so `"idea."` anchors to `idea` in either direction. */
function bare(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}]+$/u, "");
}

function lastWordOf(text: string): string | null {
  const words = text.trimEnd().split(/\s+/);
  const last = words[words.length - 1];
  return last === undefined || last === "" ? null : last;
}

function markFrom(kind: string, payload: string, marker: string, before: string | null): Mark {
  const [name = "", token] = payload.split("@", 2);
  if (kind === "pause")
    return { kind: "pause", marker, anchor: before, ms: Number(payload), name: "" };
  if (kind === "em") return { kind: "em", marker, anchor: payload, ms: 0, name: "" };
  return { kind: "cue", marker, anchor: token ?? null, ms: 0, name };
}

/**
 * Remove every well-formed marker, and record what each one was attached to.
 *
 * **`[[em:word]]` carries the word itself**, so the payload is put BACK into the text where the
 * marker stood: a lesson writes "the [[em:leaf]] is green", not the word twice. `[[pause:]]` and
 * `[[cue:]]` carry a number and a name, so they leave nothing behind — a pause therefore attaches
 * to the word written before it, and a cue to the anchor after its `@`.
 */
export function parseNarration(narration: string): { text: string; marks: readonly Mark[] } {
  const marks: Mark[] = [];
  let text = "";
  let from = 0;
  for (const match of narration.matchAll(MARKER)) {
    const [marker, kind = "", payload = ""] = match;
    text += narration.slice(from, match.index);
    from = match.index + marker.length;
    marks.push(markFrom(kind, payload, marker, lastWordOf(text)));
    if (kind === "em") text += payload;
  }
  return { text: text + narration.slice(from), marks };
}

/** Which word of `sentence` is `token`, or null when the sentence does not contain it. */
export function wordIndexOf(sentence: string, token: string): number | null {
  const starts = wordStarts(sentence);
  const wanted = bare(token);
  if (wanted === "") return null;
  for (let i = 0; i < starts.length; i += 1) {
    const end = i + 1 < starts.length ? (starts[i + 1] ?? sentence.length) : sentence.length;
    if (bare(sentence.slice(starts[i], end)) === wanted) return i;
  }
  return null;
}

/** The first sentence containing `token`, with the word's index in it. */
function locate(sentences: readonly string[], token: string): { at: number; word: number } | null {
  for (let at = 0; at < sentences.length; at += 1) {
    const word = wordIndexOf(sentences[at] ?? "", token);
    if (word !== null) return { at, word };
  }
  return null;
}

function reasonFor(mark: Mark): string | null {
  if (mark.kind === "pause" && !Number.isFinite(mark.ms)) return "pause is not a number";
  if (mark.kind === "pause" && mark.ms <= 0) return "pause is not positive";
  if (mark.kind === "cue" && !CUE_NAME.test(mark.name)) return "cue name is not an id";
  if (mark.anchor === null) return "marker has no word to attach to";
  // A phrase cannot be one word of one sentence. The text keeps it; only the stress is dropped.
  if (/\s/.test(mark.anchor)) return "anchor is more than one word";
  return null;
}

/**
 * Turn one step's narration into what the sequencer, the caption and the board need.
 *
 * A marked pause is a FLOOR under the level's own gap, never an addition to it: the pacing table is
 * a child's reading speed, so the model does not get to shorten it, nor to stack eight seconds of
 * silence onto a question by marking a pause after it.
 */
export function stepScript(narration: string, lang: LangCode): StepScript {
  const { text, marks } = parseNarration(narration);
  const spoken = splitSentences(speechText(text, lang), lang);
  const pauseFloorMs = spoken.map(() => 0);
  const emphasis: number[][] = spoken.map(() => []);
  const cues: ResolvedCue[] = [];
  const dropped: DroppedMark[] = [];

  for (const mark of marks) {
    const reason = reasonFor(mark);
    if (reason !== null) {
      dropped.push({ marker: mark.marker, reason });
      continue;
    }
    const found = locate(spoken, mark.anchor ?? "");
    if (found === null) {
      dropped.push({ marker: mark.marker, reason: "the spoken sentence has no such word" });
      continue;
    }
    if (mark.kind === "pause") {
      pauseFloorMs[found.at] = Math.max(
        pauseFloorMs[found.at] ?? 0,
        Math.min(mark.ms, MAX_PAUSE_MS),
      );
    } else if (mark.kind === "em") {
      emphasis[found.at]?.push(found.word);
    } else {
      cues.push({ name: mark.name, sentence: found.at, word: found.word });
    }
  }

  return {
    sentences: spoken,
    pauseFloorMs,
    asksQuestion: spoken.map((sentence) => /[?？]\s*$/.test(sentence)),
    emphasis,
    cues,
    dropped,
  };
}
