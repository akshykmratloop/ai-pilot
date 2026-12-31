import type { ShellStrings } from "../types";

export const EN_SHELL: ShellStrings = {
  appName: "Aria's Classroom",
  appDescription:
    "An AI teacher for kids and students. Ask anything — Aria draws it live, explains it out loud, and answers your questions.",
  homeLink: (appName) => `${appName} — home`,
  themeSystem: "system",
  themeLight: "light",
  themeDark: "dark",
  themeLabel: (current, next) => `Theme: ${current}. Switch to ${next}`,
  errorEyebrow: "Oops — chalk break",
  errorTitle: "Something went wrong in class.",
  errorText: "It wasn't anything you did. Give it another go, or pick a new topic.",
  errorRetry: "Try again",
  errorPickNew: "Pick a new topic",
  errorReference: (digest) => `Reference: ${digest}`,
  notFoundMetaTitle: "Page not found",
  notFoundEyebrow: "Hmm, 404",
  notFoundTitle: "That page wandered off.",
  notFoundText:
    "There's no lesson here. Let's head back and pick a topic — Aria is ready when you are.",
  notFoundCta: "Back to the classroom",
};
