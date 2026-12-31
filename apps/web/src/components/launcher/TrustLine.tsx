import { ShieldCheckIcon } from "@/components/ui";

export function TrustLine() {
  return (
    <p className="flex items-start gap-2 text-sm text-text-dim sm:items-center">
      <ShieldCheckIcon className="mt-0.5 shrink-0 text-xl text-brand sm:mt-0" />
      <span>
        <strong className="font-semibold text-text">Safe for kids.</strong> Every picture runs in a
        locked sandbox and topics are filtered for age-appropriate learning.
      </span>
    </p>
  );
}
