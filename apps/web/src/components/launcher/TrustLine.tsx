"use client";

import { ShieldCheckIcon } from "@/components/ui";
import { useStrings } from "@/lib/i18n";

export function TrustLine() {
  const copy = useStrings().launcher;

  return (
    <p className="flex items-start gap-2 text-sm text-text-dim sm:items-center">
      <ShieldCheckIcon className="mt-0.5 shrink-0 text-xl text-brand sm:mt-0" />
      <span>
        <strong className="font-semibold text-text">{copy.trustLead}</strong> {copy.trustText}
      </span>
    </p>
  );
}
