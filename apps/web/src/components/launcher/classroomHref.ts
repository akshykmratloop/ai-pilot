import type { Level } from "@aipilot/protocol";
import { CLASSROOM_PATH } from "./constants";

/** `/classroom?topic=<encoded>&level=<level>` — the classroom screen reads both via `useSearchParams`. */
export function buildClassroomHref(topic: string, level: Level): string {
  return `${CLASSROOM_PATH}?topic=${encodeURIComponent(topic)}&level=${encodeURIComponent(level)}`;
}
