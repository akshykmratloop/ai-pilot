import { cookies } from "next/headers";
import { RoomShell } from "@/components/shell";
import { parseLessonParams, type SearchParams } from "@/components/shell/lessonParams";
import { LANG_COOKIE, resolveLang } from "@/lib/i18n";

/**
 * The single route (§3.11). Stays a SERVER component and awaits `searchParams` here rather than
 * reading them with `useSearchParams`, which would force a Suspense boundary and ship the Zod
 * schema to the client.
 *
 * It does NOT keep this route prerendered — awaiting `searchParams` is itself what makes `/`
 * dynamic, and `next build` has said `ƒ /` since 1.0c. (An earlier version of this comment
 * claimed the opposite; the build output settled it.) That is why reading the cookie here is
 * free, and why §2.4 chose this file over the root layout, where the same read would opt every
 * static route out of prerendering.
 */
export default async function RoomPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const lesson = parseLessonParams(params);
  const jar = await cookies();
  // A started lesson carries its own language; only the launcher falls back to the cookie.
  const lang =
    lesson?.lang ??
    resolveLang(
      Array.isArray(params.lang) ? params.lang[0] : params.lang,
      jar.get(LANG_COOKIE)?.value,
    );
  return <RoomShell lesson={lesson} lang={lang} />;
}
