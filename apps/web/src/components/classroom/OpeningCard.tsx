import type { OpeningCardProps } from "./types";

/**
 * What the board shows before a picture exists. Written entirely from data the client
 * already has, so it paints in the same frame the lesson starts instead of waiting on a
 * model: the board is never later than the text beside it.
 */
export function OpeningCard({ title, note }: OpeningCardProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h2 className="font-display text-2xl font-bold text-chalk sm:text-4xl">{title}</h2>
      <span
        aria-hidden="true"
        className="h-0.5 w-48 origin-left rounded-full bg-accent-1/70 motion-safe:animate-[chalk-underline_900ms_var(--ease-out,ease-out)_both] sm:w-64"
      />
      <p className="max-w-prose text-base text-chalk-dim sm:text-lg">{note}</p>
      <span aria-hidden="true" className="flex gap-2">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="size-2 rounded-full bg-chalk-dim motion-safe:animate-[aria-bob_1400ms_ease-in-out_infinite]"
            style={{ animationDelay: `${dot * 180}ms` }}
          />
        ))}
      </span>
    </div>
  );
}
