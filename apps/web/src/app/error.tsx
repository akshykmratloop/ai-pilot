"use client";

import { useEffect } from "react";
import { AppHeader, Button, ButtonLink, Card } from "@/components/ui";

export interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** Route-level error boundary: friendly for kids, with a retry and a way home. */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    // Surface the failure for diagnostics; the message shown to kids stays calm and generic.
    console.error("[classroom] route error", error.digest ?? error.message);
  }, [error]);

  return (
    <>
      <AppHeader />
      <main id="main" className="scroll-region">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-12 sm:px-6">
          <Card as="section" tone="board" padding="lg" aria-labelledby="err-title" role="alert">
            <p className="font-display text-base font-semibold text-accent-4">Oops — chalk break</p>
            <h1 id="err-title" className="mt-2 text-4xl text-chalk sm:text-5xl">
              Something went wrong in class.
            </h1>
            <p className="mt-4 max-w-prose text-lg text-chalk-dim">
              It wasn&apos;t anything you did. Give it another go, or pick a new topic.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" onClick={reset}>
                Try again
              </Button>
              <ButtonLink
                href="/"
                size="lg"
                variant="secondary"
                className="border-chalk-dim bg-transparent text-chalk hover:bg-chalk/10"
              >
                Pick a new topic
              </ButtonLink>
            </div>
            {error.digest && (
              <p className="mt-6 text-xs text-chalk-dim">Reference: {error.digest}</p>
            )}
          </Card>
        </div>
      </main>
    </>
  );
}
