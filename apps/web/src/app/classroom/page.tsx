import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateLessonRequestSchema } from "@aipilot/protocol";
import { ClassroomScreen } from "@/components/classroom";

export const metadata: Metadata = { title: "Classroom" };

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ClassroomPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const request = CreateLessonRequestSchema.safeParse({
    topic: firstValue(params.topic),
    level: firstValue(params.level),
  });
  if (!request.success) redirect("/");

  return <ClassroomScreen topic={request.data.topic} level={request.data.level} />;
}
