import type { Metadata, Viewport } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import type { ReactNode } from "react";
import { APP_NAME, BoneyardRegistry, THEME_INIT_SCRIPT } from "@/components/ui";
import "./globals.css";

const display = Baloo_2({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-baloo",
  fallback: ["ui-rounded", "system-ui", "sans-serif"],
});

const body = Nunito({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-nunito",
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
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#111917" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the inline theme script may add data-theme before React hydrates.
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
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
