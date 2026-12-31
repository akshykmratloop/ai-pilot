import type { Metadata } from "next";
import { AppHeader, ArrowRightIcon, ButtonLink, Card } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main id="main" className="scroll-region">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-12 sm:px-6">
          <Card as="section" tone="board" padding="lg" aria-labelledby="nf-title">
            <p className="font-display text-base font-semibold text-accent-1">Hmm, 404</p>
            <h1 id="nf-title" className="mt-2 text-4xl text-chalk sm:text-5xl">
              That page wandered off.
            </h1>
            <p className="mt-4 max-w-prose text-lg text-chalk-dim">
              There&apos;s no lesson here. Let&apos;s head back and pick a topic — Aria is ready
              when you are.
            </p>
            <ButtonLink href="/" size="lg" trailingIcon={<ArrowRightIcon />} className="mt-6">
              Back to the classroom
            </ButtonLink>
          </Card>
        </div>
      </main>
    </>
  );
}
