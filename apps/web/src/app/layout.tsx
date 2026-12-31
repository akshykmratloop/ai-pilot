import type { Metadata, Viewport } from "next";
import { Baloo_2, Mukta, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { APP_NAME, BoneyardRegistry, THEME_INIT_SCRIPT } from "@/components/ui";
import { PAPER_TOKENS_DARK, PAPER_TOKENS_LIGHT } from "@/design/tokens";
import "./globals.css";

/**
 * `preload` is per CALL, not per subset: declaring "devanagari" here and leaving preload on would
 * make every English reader fetch ~115 KB of Devanagari they never see. Turning it off also drops
 * the latin preload, which is the accepted trade — Baloo 2 is display type behind `font-display:
 * swap`, and first paint is chrome, not headings. The browser's own `unicode-range` matching fetches
 * the Devanagari face only when Devanagari is actually rendered.
 */
const display = Baloo_2({
  subsets: ["latin", "devanagari"],
  display: "swap",
  variable: "--font-baloo",
  preload: false,
  fallback: ["ui-rounded", "system-ui", "sans-serif"],
});

/** English body text. Latin only, so it keeps its preload. */
const body = Nunito({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-nunito",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

/** Hindi body text (§8). Devanagari-only, so it is never preloaded for an English lesson. */
const bodyHi = Mukta({
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  display: "swap",
  variable: "--font-mukta",
  preload: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description:
    "An AI teacher for kids and students. Ask anything — Aria draws it live, explains it out loud, and answers your questions.",
  applicationName: APP_NAME,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PAPER_TOKENS_LIGHT["--bg"] },
    { media: "(prefers-color-scheme: dark)", color: PAPER_TOKENS_DARK["--bg"] },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the inline theme script may add data-theme before React hydrates.
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${bodyHi.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <BoneyardRegistry />
        <div className="app-shell">{children}</div>
      </body>
    </html>
  );
}
