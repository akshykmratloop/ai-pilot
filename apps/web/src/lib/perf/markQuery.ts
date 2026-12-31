import { MARK_SET, MarkScopeSchema, scopeKey, type MarkName, type MarkScope } from "./marks";

export interface MarkSample {
  readonly name: MarkName;
  readonly scope: MarkScope;
  readonly at: number;
}

export interface PairDelta {
  readonly scope: MarkScope;
  readonly fromAt: number;
  readonly toAt: number;
  readonly deltaMs: number;
}

/** How much of the timeline a rule actually saw, so zero violations cannot mean zero data. */
export interface PairCoverage {
  readonly paired: number;
  readonly halfPaired: number;
}

/**
 * This module's own marks, in time order. Foreign marks are filtered by name, and a mark
 * whose detail does not parse is dropped: an out-of-range scope is never written in the
 * first place, so one here means something else wrote to our names.
 */
export function snapshot(): readonly MarkSample[] {
  let entries: PerformanceEntryList;
  try {
    entries = globalThis.performance.getEntriesByType("mark");
  } catch {
    return [];
  }
  const samples: MarkSample[] = [];
  for (const entry of entries) {
    if (!MARK_SET.has(entry.name)) continue;
    // Re-bound to `unknown` before parsing: lib.dom types `detail` as `any`, and this repo
    // does not run the type-checked lint rules that would catch an unsafe read of it.
    const detail: unknown = (entry as PerformanceMark).detail;
    const scope = MarkScopeSchema.safeParse((detail as { scope?: unknown } | null)?.scope);
    if (!scope.success) continue;
    samples.push({ name: entry.name as MarkName, scope: scope.data, at: entry.startTime });
  }
  return samples.sort((a, b) => a.at - b.at);
}

const firstByScope = (
  samples: readonly MarkSample[],
  name: MarkName,
): ReadonlyMap<string, MarkSample> => {
  const found = new Map<string, MarkSample>();
  for (const sample of samples) {
    if (sample.name !== name) continue;
    const key = scopeKey(sample.scope);
    if (!found.has(key)) found.set(key, sample);
  }
  return found;
};

/** First-wins per scope: a repaired step must not pair its retry against its first text. */
export function pairDeltas(
  samples: readonly MarkSample[],
  from: MarkName,
  to: MarkName,
): readonly PairDelta[] {
  const starts = firstByScope(samples, from);
  const ends = firstByScope(samples, to);
  const deltas: PairDelta[] = [];
  for (const [key, start] of starts) {
    const end = ends.get(key);
    if (!end) continue;
    deltas.push({
      scope: start.scope,
      fromAt: start.at,
      toAt: end.at,
      deltaMs: end.at - start.at,
    });
  }
  return deltas;
}

/**
 * The denominator a latency assertion needs. A failed board emits no `visual-ready`, so
 * `pairDeltas` skips it and "zero violations" would otherwise be identical to "nothing
 * drew at all". Report this beside the deltas or the assertion proves nothing.
 */
export function pairCoverage(
  samples: readonly MarkSample[],
  from: MarkName,
  to: MarkName,
): PairCoverage {
  const starts = firstByScope(samples, from);
  const ends = firstByScope(samples, to);
  let paired = 0;
  for (const key of starts.keys()) if (ends.has(key)) paired += 1;
  return { paired, halfPaired: starts.size - paired };
}

/**
 * null when the mark is absent OR when it predates `from` — a retry re-based the epoch,
 * and a duration measured across that would be negative.
 */
export function sinceRunStart(
  samples: readonly MarkSample[],
  name: MarkName,
  from?: number | null,
): number | null {
  if (from === undefined || from === null) return null;
  const first = samples.find((sample) => sample.name === name);
  if (!first || first.at < from) return null;
  return first.at - from;
}
