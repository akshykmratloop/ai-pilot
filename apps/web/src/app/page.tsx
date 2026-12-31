import { RoomShell } from "@/components/shell";
import { parseLessonParams, type SearchParams } from "@/components/shell/lessonParams";

/**
 * The single route (§3.11). Stays a SERVER component and awaits `searchParams` here rather than
 * reading them with `useSearchParams`, which would force a Suspense boundary and stop `/` being
 * prerendered. Awaiting here also keeps the Zod schema out of the client bundle.
 */
export default async function RoomPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <RoomShell lesson={parseLessonParams(await searchParams)} />;
}
