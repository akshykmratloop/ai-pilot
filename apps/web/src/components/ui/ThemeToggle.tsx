"use client";

import { useSyncExternalStore } from "react";
import { IconButton, type IconButtonProps } from "./IconButton";
import { MonitorIcon, MoonIcon, SunIcon, type IconProps } from "./icons";
import {
  getServerThemePreference,
  getThemePreference,
  nextThemePreference,
  setThemePreference,
  subscribeTheme,
  type ThemePreference,
} from "./theme";

const LABEL: Record<ThemePreference, string> = {
  system: "system",
  light: "light",
  dark: "dark",
};

const ICON: Record<ThemePreference, (props: IconProps) => React.JSX.Element> = {
  system: MonitorIcon,
  light: SunIcon,
  dark: MoonIcon,
};

export type ThemeToggleProps = Pick<IconButtonProps, "variant" | "size" | "className">;

/** Cycles system → light → dark. Persists the choice and applies it to <html data-theme>. */
export function ThemeToggle(props: ThemeToggleProps) {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemePreference,
    getServerThemePreference,
  );
  const next = nextThemePreference(preference);
  const Icon = ICON[preference];

  return (
    <IconButton
      label={`Theme: ${LABEL[preference]}. Switch to ${LABEL[next]}`}
      onClick={() => setThemePreference(next)}
      data-theme-preference={preference}
      {...props}
    >
      <Icon />
    </IconButton>
  );
}
