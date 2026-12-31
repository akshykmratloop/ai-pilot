import type { MetricsSink, ModelCallRecord } from "../providers/llm/base";

export interface MetricsLogger {
  info(details: Record<string, unknown>, message: string): void;
  warn(details: Record<string, unknown>, message: string): void;
}

/** One structured line per model call. Carries no prompt, no output and no key. */
export function createLogMetricsSink(log: MetricsLogger): MetricsSink {
  return { record: (record) => log.info({ ...record }, "model call") };
}

/**
 * A broken sink must never take a lesson down, and must never disappear quietly either:
 * the failure is reported on the logger instead of being swallowed.
 */
export function guardMetricsSink(inner: MetricsSink, log: MetricsLogger): MetricsSink {
  return {
    record: (record) => {
      try {
        inner.record(record);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        log.warn({ reason, provider: record.provider }, "model metrics sink failed");
      }
    },
  };
}

/** In-memory records for the measurement harness and for core tests. */
export class CollectingMetricsSink implements MetricsSink {
  private readonly entries: ModelCallRecord[] = [];

  record(record: ModelCallRecord): void {
    this.entries.push(record);
  }

  get records(): readonly ModelCallRecord[] {
    return this.entries;
  }

  forLesson(lessonId: string): ModelCallRecord[] {
    return this.entries.filter((entry) => entry.lessonId === lessonId);
  }
}
