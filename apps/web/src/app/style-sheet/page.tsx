import { STYLE_CATALOG, STYLE_GROUPS, stylesInGroup, strings } from "@aipilot/protocol";
import { STYLE_THUMBS } from "@/components/style/thumbs";

/**
 * The contact sheet for all 35 styles (1.7b).
 *
 * Its acceptance is the owner looking at it, which is why it is a plain page rather than part of
 * the classroom: the job is to let one person see, in one scroll, whether the 35 looks actually
 * separate — and whether each `direction` line describes the drawing beside it. Those lines are
 * what the visual prompt sends to the model, so a line that says nothing distinct is a style that
 * will come back as the same clean vector diagram as its neighbours.
 *
 * English only, deliberately: `direction` and `bestFor` are English catalog constants, and this
 * page exists to review them rather than to be used in a lesson.
 */
export const metadata = {
  title: "Style sheet — all 35",
};

const COPY = strings("en").launcher;

export default function StyleSheetPage() {
  return (
    <main className="h-dvh overflow-y-auto overscroll-none bg-bg px-6 py-8 text-text">
      <header className="mx-auto mb-8 max-w-5xl">
        <h1 className="font-display text-3xl font-bold">{COPY.styleLabel}</h1>
        <p className="mt-2 text-sm text-text-dim">
          All 35, in the owner&apos;s seven groups. Each card shows the drawing, the honesty label,
          the note a student sees, and the art direction sent to the model.
        </p>
      </header>

      {STYLE_GROUPS.map((group) => (
        <section key={group} className="mx-auto mb-10 max-w-5xl">
          <h2 className="mb-3 border-b border-border pb-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
            {COPY.styleGroups[group] ?? group} · {stylesInGroup(group).length}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stylesInGroup(group).map((style) => {
              const Thumb = STYLE_THUMBS[style.id];
              const record = STYLE_CATALOG[style.id];
              return (
                <article
                  key={style.id}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3"
                >
                  {/* The board's own background, because every thumbnail is drawn in chalk. */}
                  <div className="aspect-[96/60] w-full rounded-lg border border-board-frame bg-board p-2">
                    <Thumb title={style.label.en} />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold">{style.label.en}</h3>
                    <code className="text-[0.65rem] text-text-muted">{style.id}</code>
                  </div>
                  <p className="text-xs text-text-dim">{record.direction}</p>
                  <p className="text-[0.7rem] text-text-muted">
                    <span className="font-semibold uppercase">{record.honesty}</span>
                    {record.note ? ` · ${record.note.en}` : null}
                  </p>
                  <p className="text-[0.7rem] text-text-muted">
                    Suits: {record.bestFor.join(", ")}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
