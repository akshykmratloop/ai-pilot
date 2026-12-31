"use client";

import { strings } from "@aipilot/protocol";
import { useEffect } from "react";
import { AppHeader, Button, ButtonLink, Card } from "@/components/ui";

export interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * English, for the same reason as `not-found.tsx`: a route-level error boundary renders ABOVE
 * `RoomShell`, so it is outside the provider that knows the lesson language. `useStrings()` would
 * compile here and silently return English anyway; reading the catalog directly says so instead.
 */
const copy = strings("en").shell;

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
            <p className="font-display text-base font-semibold text-accent-4">
              {copy.errorEyebrow}
            </p>
            <h1 id="err-title" className="mt-2 text-4xl text-chalk sm:text-5xl">
              {copy.errorTitle}
            </h1>
            <p className="mt-4 max-w-prose text-lg text-chalk-dim">{copy.errorText}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" onClick={reset}>
                {copy.errorRetry}
              </Button>
              <ButtonLink
                href="/"
                size="lg"
                variant="secondary"
                className="border-chalk-dim bg-transparent text-chalk hover:bg-chalk/10"
              >
                {copy.errorPickNew}
              </ButtonLink>
            </div>
            {error.digest && (
              <p className="mt-6 text-xs text-chalk-dim">{copy.errorReference(error.digest)}</p>
            )}
          </Card>
        </div>
      </main>
    </>
  );
}
