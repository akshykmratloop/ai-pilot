import type { LangCode, Level, StyleChoice } from "@aipilot/protocol";
import { ROOM_PATH } from "./constants";

/**
 * `/?topic=<encoded>&level=<level>` — the canonical URL for a lesson.
 *
 * `lang` rides along so a shared link opens in the language it was shared in, on any device,
 * whatever the reader's own cookie says (§2.4's precedence).
 *
 * The classroom is a screen of the single `/` route (§3.11), and `app/page.tsx` reads these from the
 * server `searchParams` prop. It is deliberately NOT `/classroom?...`: pushing that would bounce
 * through a server redirect back to `/?...` on every class start, a wasted round trip on the hottest
 * path in the app. `/classroom` still accepts the same params as a deep-link redirect.
 */
export function buildClassroomHref(
  topic: string,
  level: Level,
  lang: LangCode,
  style: StyleChoice,
): string {
  // `encodeURIComponent`, not `URLSearchParams`: the latter is form encoding, so it would turn
  // every space into '+' and change the shape of every lesson URL for no reason.
  const query = `topic=${encodeURIComponent(topic)}&level=${encodeURIComponent(level)}`;
  const tail = `lang=${encodeURIComponent(lang)}&style=${encodeURIComponent(style)}`;
  return `${ROOM_PATH}?${query}&${tail}`;
}
