"use client";

export interface CaptionWordsProps {
  sentence: string;
  /** Which word to mark, or null when there is no word timing (tier C). */
  activeWord: number | null;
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
export function CaptionWords({ sentence, activeWord }: CaptionWordsProps) {
  // Split keeping the separators, so the spacing a reader relies on survives.
  const tokens = sentence.split(/(\s+)/);
  let wordIndex = -1;

  return (
    <>
      {tokens.map((token, at) => {
        if (/^\s+$/.test(token) || token === "") return token;
        wordIndex += 1;
        const isActive = wordIndex === activeWord;
        return (
          <span
            key={`${at}-${token}`}
            className={
              isActive
                ? "font-semibold text-chalk transition-colors duration-150 motion-reduce:transition-none"
                : "text-chalk-dim transition-colors duration-150 motion-reduce:transition-none"
            }
          >
            {token}
          </span>
        );
      })}
    </>
  );
}
