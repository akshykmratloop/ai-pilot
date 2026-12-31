import { TopicLauncher } from "@/components/launcher";
import { AppHeader } from "@/components/ui";

export default function LauncherPage() {
  return (
    <>
      <AppHeader />
      <main id="main" className="scroll-region">
        <TopicLauncher />
      </main>
    </>
  );
}
