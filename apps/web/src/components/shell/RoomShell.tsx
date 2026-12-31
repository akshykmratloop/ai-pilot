import type { Level } from "@aipilot/protocol";
import { AppHeader } from "@/components/ui";
import { ClassroomScreen } from "@/components/classroom";
import { TopicLauncher } from "@/components/launcher";

export interface RoomShellProps {
  /** A validated lesson request, or null for the launcher. Parsed on the server — see `app/page.tsx`. */
  lesson: { topic: string; level: Level } | null;
}

/**
 * The one route. Which screen you see is state, not a URL segment.
 *
 * Why this exists (§3.11): Home and Classroom used to be separate routes, so moving between them
 * tore down and rebuilt the whole board subtree. A single route gives the board one long-lived
 * parent to hang from.
 *
 * What this does NOT do, stated because the approved plan's wording invites the opposite reading:
 * it does not make the board persistent. `Blackboard` is keyed on a hash of the visual's HTML
 * (`prepareVisual.ts`) and `BlackboardStage` unmounts it whenever a visual is pending, so the frame
 * still reboots on every step — by design, and pinned by `Blackboard.test.tsx`. The plan agrees with
 * itself here: §3.2 says legacy html visuals "still get a fresh per-visual iframe". A persistent
 * frame needs a stable `visualId` to patch instead of an HTML hash, which task 1.3b introduces, and
 * the frame itself is task 1.8a. This is the precondition for that work, not the work.
 */
export function RoomShell({ lesson }: RoomShellProps) {
  if (lesson) {
    return <ClassroomScreen topic={lesson.topic} level={lesson.level} />;
  }

  return (
    <>
      <AppHeader />
      <main id="main" className="scroll-region">
        <TopicLauncher />
      </main>
    </>
  );
}
