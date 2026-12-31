import { strings } from "@aipilot/protocol";
import type { Metadata } from "next";
import { AppHeader, ArrowRightIcon, ButtonLink, Card } from "@/components/ui";

/**
 * English, and stated rather than overlooked: a 404 has no lesson, so there is no lesson language
 * to read. The `aria_lang` cookie of commit 4a is the language source this surface would need.
 */
const copy = strings("en").shell;

export const metadata: Metadata = { title: copy.notFoundMetaTitle };

export default function NotFound() {
  return (
    <>
      <AppHeader />
      <main id="main" className="scroll-region">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-12 sm:px-6">
          <Card as="section" tone="board" padding="lg" aria-labelledby="nf-title">
            <p className="font-display text-base font-semibold text-accent-1">
              {copy.notFoundEyebrow}
            </p>
            <h1 id="nf-title" className="mt-2 text-4xl text-chalk sm:text-5xl">
              {copy.notFoundTitle}
            </h1>
            <p className="mt-4 max-w-prose text-lg text-chalk-dim">{copy.notFoundText}</p>
            <ButtonLink href="/" size="lg" trailingIcon={<ArrowRightIcon />} className="mt-6">
              {copy.notFoundCta}
            </ButtonLink>
          </Card>
        </div>
      </main>
    </>
  );
}
