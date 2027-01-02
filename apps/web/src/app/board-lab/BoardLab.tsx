"use client";

import {
  LANG_CODES,
  LEVELS,
  STYLE_IDS,
  type LangCode,
  type Level,
  type SceneBoardItem,
  type StyleId,
} from "@aipilot/protocol";
import { useMemo, useState } from "react";
import { DRAWN_PRESETS } from "@/board-engine/presets";
import { PersistentBoard } from "@/visual-runtime";
import { LAB_FIXTURES } from "./fixtures";
import { LabControls } from "./LabControls";

/**
 * The only thing that can put a scene into the persistent frame before slice 4 exists.
 *
 * `playwright.config.ts` starts the API with the fake provider, which emits `format: "html"`, and
 * `VISUAL_FORMAT` is not built — so without this route the frame's render path has no executable
 * caller at all and criteria 1, 2 and 6 would be asserted against a board nothing ever drew on.
 *
 * It mounts the real `PersistentBoard`, not a stand-in: the whole point is that the iframe, the
 * srcdoc, the handshake, the port and the engine bundle are the production ones.
 */

const FIRST_FIXTURE = LAB_FIXTURES[0] as (typeof LAB_FIXTURES)[number];

/*
 * The drawn presets, narrowed through the catalog rather than cast.
 *
 * `BoardPreset.id` is a plain string because the engine holds no value import of the protocol
 * (`importHygiene.test.ts`), so intersecting the two lists here is what turns the engine's ids back
 * into `StyleId` — and a preset the catalog does not define would simply vanish from the control
 * instead of reaching `BoardItem` as an invalid style.
 */
const DRAWN_IDS = new Set(DRAWN_PRESETS.map((preset) => preset.id));
const DRAWN_PRESET_IDS: readonly StyleId[] = STYLE_IDS.filter((id) => DRAWN_IDS.has(id));

export interface LabSelection {
  fixtureId: string;
  preset: StyleId;
  lang: LangCode;
  level: Level;
}

interface Outcome {
  state: "rendered" | "error";
  detail: string;
}

export function BoardLab(): React.JSX.Element {
  const [selection, setSelection] = useState<LabSelection>({
    fixtureId: FIRST_FIXTURE.id,
    preset: FIRST_FIXTURE.preset,
    lang: FIRST_FIXTURE.lang,
    level: "primary",
  });
  const [paused, setPaused] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const fixture = LAB_FIXTURES.find((entry) => entry.id === selection.fixtureId) ?? FIRST_FIXTURE;

  /*
   * A fresh id per selection, because `PersistentBoard` redraws on a CHANGE of `visualId` — which is
   * the behaviour the classroom needs (a re-render must not re-send the same picture) and exactly
   * what would make a preset or language switch here do nothing. Each selection genuinely is a
   * different picture, so it gets a different id rather than a counter bolted onto the same one.
   */
  const item = useMemo<SceneBoardItem>(
    () => ({
      visualId: crypto.randomUUID(),
      stepIndex: 0,
      origin: "plan",
      lang: selection.lang,
      style: selection.preset,
      body: {
        format: "scene",
        version: 1,
        preset: selection.preset,
        lang: selection.lang,
        text: fixture.text,
        rev: 0,
      },
    }),
    [selection.lang, selection.preset, fixture.text],
  );

  return (
    <main className="flex h-dvh flex-col gap-4 overflow-hidden bg-bg p-4 text-text">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-2xl font-bold">Board lab</h1>
        <p className="text-xs text-text-muted">
          One persistent frame, fed §3.1&apos;s worked scenes. Dev route; no lesson, no API call.
        </p>
      </header>

      <LabControls
        selection={selection}
        presets={DRAWN_PRESET_IDS}
        langs={LANG_CODES}
        levels={LEVELS}
        paused={paused}
        onSelect={(next) => {
          setOutcome(null);
          setSelection(next);
        }}
        onTogglePause={() => setPaused((previous) => !previous)}
      />

      <p className="text-xs text-text-dim" data-testid="lab-note">
        {fixture.pending ?? "Drawn by this slice in full."}
        {outcome === null ? null : ` · ${outcome.state}: ${outcome.detail}`}
      </p>

      <div className="min-h-0 flex-1 rounded-lg border-4 border-board-frame bg-board p-2">
        <PersistentBoard
          item={item}
          level={selection.level}
          lang={selection.lang}
          lessonId="board-lab"
          paused={paused}
          onRendered={(visualId, ms) =>
            setOutcome({ state: "rendered", detail: `${Math.round(ms)} ms` })
          }
          onError={(message) => setOutcome({ state: "error", detail: message })}
        />
      </div>
    </main>
  );
}
