import { redirect } from "next/navigation";
import { buildClassroomHref } from "@/components/launcher";
import { parseLessonParams, type SearchParams } from "@/components/shell";

/**
 * Deep links only. The classroom is a screen of the single `/` route now (§3.11), so this segment
 * exists purely so shared and bookmarked `/classroom?...` URLs keep working.
 *
 * It re-validates rather than forwarding params blindly: an invalid request still lands on the
 * launcher, which is what this page did before it became a redirect.
 */
export default async function ClassroomPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const lesson = parseLessonParams(await searchParams);
  redirect(lesson ? buildClassroomHref(lesson.topic, lesson.level) : "/");
}
