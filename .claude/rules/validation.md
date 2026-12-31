# Validation

Zod at every boundary (`packages/protocol` is the source of truth). Every field: type, min, max, pattern, sanitize. Topic ≤ 200 chars, question ≤ 1000. Frontend validation is UX only.

**Sanitize order (`cleanText`): NFC → strip controls (keep tab/LF/CR) → strip invisibles (keep ZWJ/ZWNJ) → NFC again → collapse whitespace → trim.** Bounds are measured in **graphemes**, not code points, and oversized input is rejected, not truncated.

**`cleanText` does NOT strip HTML, deliberately.** No tag-name regex can both keep `x<y और y>z` and remove `<x onmouseover=…>` — they are the same shape — and a repeated strip fails open by manufacturing a complete tag out of harmless bracket noise. So `<` and `>` are ordinary text, and markup is neutralised where it can do harm:

- prompts: every untrusted value goes through `plain()`/`fence()` in `prompts/shared.ts`, enforced by `prompts/fencing.test.ts`;
- UI: React renders this text in text nodes, where markup is inert;
- the board: model-written HTML travels a separate path with its own fragment sanitizer and a locked-down sandbox.

Do not re-add a regex HTML strip here. Reading text aloud is a different concern and stays in `speechClean`.
