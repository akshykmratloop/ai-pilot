"use client";

export interface CaptionWordsProps {
  sentence: string;
  /** Which word to mark, or null when there is no word timing (tier C). */
  activeWord: number | null;
  /** Words the lesson asked to stress, from its `[[em:]]` markers. */
  emphasis?: readonly number[];
}

/**
 * Emphasis colours the word; being spoken brightens and weights it.
 *
 * A word that is both keeps the bright chalk, because where Aria is now matters more than what the
 * lesson wanted stressed — but it keeps the weight, so the stress does not vanish as she passes it.
 */
function classFor(isActive: boolean, isEmphasised: boolean): string {
  const colour = isActive ? "text-chalk" : isEmphasised ? "text-accent-1" : "text-chalk-dim";
  const weight = isActive || isEmphasised ? "font-semibold" : "";
  return `${colour} ${weight} transition-colors duration-150 motion-reduce:transition-none`;
}

/**
 * One sentence, drawn word by word, with the word being spoken marked.
 *
 * **This is decorative by construction.** It is rendered inside an `aria-hidden` node, and the
 * sentence is announced once by a separate visually-hidden `role="status"` beside it. A highlight
 * that moved INSIDE a live region would re-announce the whole caption on every word, which is
 * worse than having no highlight at all — `TeacherPanel` documents the one-status-region rule this
 * preserves.
 *
 * The mark is colour and weight only: no transform, and no transition under reduced motion. The
 * word still advances there, because which word is being said is information rather than
 * decoration; only its animation goes.
 */
export function CaptionWords({ sentence, activeWord, emphasis }: CaptionWordsProps) {
  // Split keeping the separators, so the spacing a reader relies on survives.
  const tokens = sentence.split(/(\s+)/);
  // A set, because the lookup below runs once per word of every sentence Aria says.
  const stressed = new Set(emphasis);
  let wordIndex = -1;

  return (
    <>
      {tokens.map((token, at) => {
        if (/^\s+$/.test(token) || token === "") return token;
        wordIndex += 1;
        const index = wordIndex;
        return (
          <span
            key={`${at}-${token}`}
            className={classFor(index === activeWord, stressed.has(index))}
          >
            {token}
          </span>
        );
      })}
    </>
  );
}
