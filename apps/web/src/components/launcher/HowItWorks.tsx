"use client";

import type { ReactNode } from "react";
import { HandIcon, MessageIcon, PencilIcon } from "@/components/ui";
import { useStrings } from "@/lib/i18n";

interface Step {
  title: string;
  text: string;
  icon: ReactNode;
  color: string;
}

export function HowItWorks() {
  const copy = useStrings().launcher;
  const steps: readonly Step[] = [
    {
      title: copy.howAskTitle,
      text: copy.howAskText,
      icon: <MessageIcon />,
      color: "bg-accent-2/25 text-text",
    },
    {
      title: copy.howDrawTitle,
      text: copy.howDrawText,
      icon: <PencilIcon />,
      color: "bg-accent-1/30 text-text",
    },
    {
      title: copy.howHandTitle,
      text: copy.howHandText,
      icon: <HandIcon />,
      color: "bg-accent-3/30 text-text",
    },
  ];

  return (
    <section aria-labelledby="how-title" className="flex flex-col gap-4">
      <h2 id="how-title" className="text-2xl text-text">
        {copy.howTitle}
      </h2>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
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
