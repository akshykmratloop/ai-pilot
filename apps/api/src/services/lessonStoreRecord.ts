import { z } from "zod";
import { MAX_STORED_ITEMS, StoredLessonSchema } from "@aipilot/protocol";

/**
 * The on-disk shape of one lesson, shared by the writer and the loader (task 1.12).
 *
 * Its own module so neither side imports the other: `lessonStoreFile.ts` writes this and
 * `lessonStoreLoad.ts` reads it, and putting the format in either would make them a cycle.
 */

export const RECORD_FILE = "record.json";

/**
 * The record as it is written: the stored lesson minus its pictures, plus the ids that name them.
 *
 * Derived from `StoredLessonSchema` rather than spelled out a second time, so a field added to a
 * stored lesson cannot be quietly left out of the file — it would fail to parse back instead.
 *
 * `itemIds` exists because per-item files have no order of their own, and the store's "the array
 * is the order" rule depends on having one: without it a restart returns the pictures in
 * filesystem order, and both the eviction order and "the stored answer picture" become arbitrary.
 */
export const StoredRecordSchema = StoredLessonSchema.omit({ items: true }).extend({
  itemIds: z.array(z.uuid()).max(MAX_STORED_ITEMS),
});
export type StoredRecord = z.infer<typeof StoredRecordSchema>;
