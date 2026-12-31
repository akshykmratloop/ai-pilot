import type { ReactNode } from "react";
import { HandIcon, MessageIcon, PencilIcon } from "@/components/ui";

interface Step {
  title: string;
  text: string;
  icon: ReactNode;
  color: string;
}

const STEPS: readonly Step[] = [
  {
    title: "Ask",
    text: "Type any topic or question, big or small.",
    icon: <MessageIcon />,
    color: "bg-accent-2/25 text-text",
  },
  {
    title: "Watch Aria draw",
    text: "She sketches live pictures and explains out loud.",
    icon: <PencilIcon />,
    color: "bg-accent-1/30 text-text",
  },
  {
    title: "Raise your hand",
    text: "Interrupt any time. Aria answers — and draws that too.",
    icon: <HandIcon />,
    color: "bg-accent-3/30 text-text",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="flex flex-col gap-4">
      <h2 id="how-title" className="text-2xl text-text">
        How class works
      </h2>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4"
          >
            <span
              className={`flex size-12 shrink-0 items-center justify-center rounded-pill text-2xl ${step.color}`}
            >
              {step.icon}
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-lg text-text">
                <span className="text-text-dim">{index + 1}. </span>
                {step.title}
              </h3>
              <p className="text-sm text-text-dim">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
