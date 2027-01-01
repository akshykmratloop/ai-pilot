/**
 * Clean markdown, URLs, symbols, and HTML from text for speech synthesis.
 * Ported from voice-agent-ref/services/voice-worker/src/.../speech_clean.py
 */

/**
 * Strip markdown (headers, bold/italic, lists, code, links → labels),
 * URLs, HTML tags, emoji, stray symbols.
 * Keeps sentence punctuation. Collapses whitespace.
 */
export function cleanForSpeech(text: string): string {
  // Remove code fence markers (``` markers) but keep content
  let result = text.replace(/```/g, "");

  // Remove markdown bold/italic/code
  result = result.replace(/\*\*|__/g, "").replace(/`/g, "");

  // Convert markdown links [text](url) → text
  result = result.replace(/\[([^[\]\n]*)\]\(([^()\s]*)\)/g, "$1");

  // Remove bare URLs
  result = result.replace(/https?:\/\/\S+/g, "");

  // Remove HTML tags — a tag SHAPE, with no free words inside it.
  //
  // `/<[^>]+>/g` matched from the first `<` to the first `>`, which in "यदि 3 < 5 और 7 > 4" is
  // "< 5 और 7 >" — so the whole comparison was deleted before `spokenForm` could turn it into
  // "से छोटा"/"से बड़ा", and a Hindi lesson said "यदि 3  4". Two comparisons vanished while `≤`
  // and `≥` survived, because they are not `<`. The shipped comparison tests never caught it
  // because they call `spokenForm` directly and never the composed `speechText`.
  //
  // This is the failure `.claude/rules/validation.md` predicts for any tag-name regex, and that
  // rule is why `cleanText` has none. It scopes itself to `cleanText` though — "do not re-add a
  // regex HTML strip HERE" — and hands this path over in its last sentence: "Reading text aloud
  // is a different concern and stays in `speechClean`." So this is work inside the boundary the
  // rule drew, not an exception to it.
  //
  // Two limitations, pinned as tests rather than left to be rediscovered:
  //   - an attribute-bearing tag (`<img src=x onerror=boom>`) is left in place and READ ALOUD.
  //     That is a quality defect, not a vulnerability: the string reaches `speechSynthesis`,
  //     never `innerHTML`, and `SPOKEN_STYLE` already forbids the model from emitting markup.
  //   - "x<y>z" — single-letter operands, no spaces — is still stripped to "xz", being
  //     indistinguishable from `<y>`. `spokenForm`'s comparison rule allows spaces on both
  //     sides, so the spaced form is the norm and this is the one unspaced case.
  result = result.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*\s*\/?>/g, "");

  // Remove line markers (headers, lists) only at line start
  result = result
    .split("\n")
    .map((line) => {
      const stripped = line.trim();
      if (!stripped) return "";
      // Match # ## ### - * 1. 2. etc at line start (with optional leading space)
      const match = stripped.match(/^(#{1,6}|-|\*|\d{1,3}\.)\s+/);
      return match ? stripped.slice(match[0].length) : stripped;
    })
    .join(" ");

  // Remove emoji (most common Unicode emoji ranges)
  result = result.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "");

  // Collapse multiple spaces/tabs/newlines to single space
  result = result.replace(/\s+/g, " ");

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}
