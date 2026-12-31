# Validation

Zod at every boundary (`packages/protocol` is the source of truth). Every field: type, min, max, pattern, sanitize. Sanitize order: trim → strip control chars → strip HTML → NFC → hard cap. Topic ≤ 200 chars, question ≤ 1000. Frontend validation is UX only.
