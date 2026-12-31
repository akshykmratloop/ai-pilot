"use client";

import { Card } from "@/components/ui";
import { useStrings } from "@/lib/i18n";
import { ChalkDoodle } from "./ChalkDoodle";

/** The chalkboard hero: the promise, written in chalk. */
export function HeroBoard() {
  const copy = useStrings().launcher;

  return (
    <Card
      as="section"
      tone="board"
      padding="lg"
      aria-labelledby="hero-title"
      className="relative overflow-hidden"
    >
      <ChalkDoodle className="absolute -right-6 -top-4 hidden w-80 md:block lg:w-96" />
      <div className="relative flex max-w-2xl flex-col gap-4">
        <p className="font-display text-base font-semibold text-accent-1">{copy.heroEyebrow}</p>
        <h1 id="hero-title" className="text-4xl text-chalk sm:text-5xl lg:text-6xl">
          {copy.heroTitle}
          <span className="mt-2 block text-2xl font-semibold text-chalk-dim sm:text-3xl lg:text-4xl">
            {copy.heroSubtitle}
          </span>
        </h1>
      </div>
      <ChalkDoodle className="mt-4 w-full max-w-xs self-center md:hidden" />
    </Card>
  );
}
