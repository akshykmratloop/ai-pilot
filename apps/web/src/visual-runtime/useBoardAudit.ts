"use client";

import type { LangCode, Level } from "@aipilot/protocol";
import { useCallback, useRef, useState } from "react";
import { auditVisual, type AuditRuleId, type AuditViolation } from "./audit";
import type { AuditReport } from "./messages";

/**
 * The parent half of the picture audit: evaluate, log, count.
 *
 * It deliberately does NOT act. Task 1.11 owns the response — deterministic autofit for the
 * engine-caused rules, one repair call for the model-caused ones — and acting here would mean
 * spending a model call on a rule whose threshold has never been measured against a real frame.
 * What this gives 1.11 and the Phase-1a exit is the number: how often, and which rule.
 *
 * Named as the consumer in the plan so the `audit` message is not a channel nobody reads.
 */

export interface BoardAuditOptions {
  level: Level;
  /** The language the PICTURE was drawn in, which after a mid-class switch is not the lesson's. */
  lang: LangCode;
  /** How many labels the plan asked for, so a missing overlay can be told from "no labels". */
  plannedLabels: number;
}

export interface BoardAudit {
  /** Hand to `createBridge`'s `onAudit`. */
  onAudit: (report: AuditReport) => void;
  /** The most recent evaluation, for whoever wants to show or assert it. */
  violations: readonly AuditViolation[];
  /** How many of each rule have fired across every picture this hook has seen. */
  counts: Readonly<Partial<Record<AuditRuleId, number>>>;
}

export function useBoardAudit(options: BoardAuditOptions): BoardAudit {
  const [violations, setViolations] = useState<readonly AuditViolation[]>([]);
  /* A ref, not state: the counts are telemetry, and re-rendering the board because a label was
     measured as small would be a worse bug than the small label. */
  const counts = useRef<Partial<Record<AuditRuleId, number>>>({});
  const { level, lang, plannedLabels } = options;

  const onAudit = useCallback(
    (report: AuditReport) => {
      const found = auditVisual({ ...report, level, lang, plannedLabels });
      for (const violation of found) {
        counts.current[violation.ruleId] = (counts.current[violation.ruleId] ?? 0) + 1;
      }
      setViolations(found);
      if (found.length > 0) {
        /* One line per picture, not per violation: this is a quality signal for the 1a exit, not
           an error, and a picture with eight small labels is one finding about one picture.
           `console` is the same sink `app/error.tsx` uses, until 1.1's telemetry covers the
           client side. */
        console.info("[board audit]", found.map((v) => `${v.ruleId}: ${v.detail}`).join(" | "));
      }
    },
    [level, lang, plannedLabels],
  );

  return { onAudit, violations, counts: counts.current };
}
