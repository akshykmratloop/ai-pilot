import { z } from "zod";
import { BoardItemSchema } from "./board";
import { LessonEventSchema } from "./events";
import { LangCodeSchema } from "./language";
import { LessonPlanSchema, LevelSchema } from "./lesson";
import { boundedText } from "./sanitize";
import { StyleChoiceSchema } from "./styles";

/**
 * What a lesson has to survive a reload and a restart (requirement K8, task 1.12).
 *
 * K8 is two defects under one id, and the schemas here serve one each. A browser reload buys a
 * second paid lesson because nothing on the client remembers that one exists; an API restart ends
 * Q&A because the store is a `Map` in one process. `LessonSnapshotSchema` answers the first and
 * `StoredLessonSchema` the second.
 *
 * These live in the protocol rather than in `apps/api` for the ordinary reason: the snapshot is a
 * response body the web app parses, so both sides must agree on it, and `StoredLesson` becomes
 * untrusted input the moment it is written to disk and read back.
 */

/**
 * One question and the answer Aria gave, as it is stored.
 *
 * It replaces a bare TypeScript interface, and the upgrade is not cosmetic: persistence turns this
 * into bytes on disk that are parsed back, so it needs bounds like every other boundary.
 *
 * `answer` is 1500 because `TutorAnswerSchema.narration` is 1500 — a stored answer must never fail
 * the schema that reads it back. `caption` and `visualBrief` are here so a repair of an answer's
 * picture stops inventing them: `BoardItemSchema` carries neither, and before this the redraw used
 * a generic caption and a generic brief while the real ones had simply not been kept.
 * `visualBrief` is nullable because an answer with no picture has no brief.
 */
export const ExchangeTurnSchema = z.object({
  question: boundedText(1, 1000),
  answer: boundedText(1, 1500),
  caption: boundedText(1, 200),
  visualBrief: boundedText(1, 800).nullable(),
});
export type ExchangeTurn = z.infer<typeof ExchangeTurnSchema>;

/** The board items one lesson may keep. 8 plan steps plus a few answers; see `lessonStore.ts`. */
export const MAX_STORED_ITEMS = 12;

/**
 * A lesson as it is held in memory and written to disk.
 *
 * This is the COMPLETE record — `plan` is never null here. The store also holds a *pending* record
 * between `plan_started` and the plan's arrival, so that step 0's picture (which is drawn while the
 * planner is still writing) has somewhere to go; a pending record is deliberately not described by
 * this schema and is never persisted, because there is nothing to resume until a plan exists.
 */
export const StoredLessonSchema = z.object({
  plan: LessonPlanSchema,
  level: LevelSchema,
  lang: LangCodeSchema,
  /** The lesson-level CHOICE, which may be "auto" — not what any one picture was drawn in. */
  style: StyleChoiceSchema,
  history: z.array(ExchangeTurnSchema).max(4),
  items: z.array(BoardItemSchema).max(MAX_STORED_ITEMS),
  expiresAt: z.number().int().nonnegative(),
});
export type StoredLesson = z.infer<typeof StoredLessonSchema>;

/**
 * A class replayed as the EVENTS a fresh subscriber would have seen, not as a shape of its own.
 *
 * That choice is the reason this task is small: the web reducer already knows how to build a
 * classroom from `plan_started` → `plan_step`* → `plan` → `board_item`*, so a replay needs no
 * second rehydrate path. A bespoke snapshot shape would need one, and a second path is how a
 * resumed class drifts from a fresh one in ways nobody notices until a student is looking at it.
 *
 * `history` rides alongside rather than inside `events`, because the transcript is not an event:
 * replaying `answer` would put the classroom back into the answering phase for a question that was
 * answered an hour ago.
 *
 * The cap is 50: 1 header + 8 steps (`LessonPlanSchema.steps` is `.max(8)`) + 1 plan + 12 items +
 * up to 8 synthesised `board_item_failed`. A response schema with an unbounded array is an
 * unbounded response.
 */
export const LessonSnapshotSchema = z.object({
  events: z.array(LessonEventSchema).min(1).max(50),
  history: z.array(ExchangeTurnSchema).max(4),
});
export type LessonSnapshot = z.infer<typeof LessonSnapshotSchema>;
