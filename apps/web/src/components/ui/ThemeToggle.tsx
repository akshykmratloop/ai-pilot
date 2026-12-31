"use client";

import type { ShellStrings } from "@aipilot/protocol";
import { useSyncExternalStore } from "react";
import { useStrings } from "@/lib/i18n";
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

function themeNames(copy: ShellStrings): Record<ThemePreference, string> {
  return { system: copy.themeSystem, light: copy.themeLight, dark: copy.themeDark };
}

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
  const copy = useStrings().shell;
  const names = themeNames(copy);
  const next = nextThemePreference(preference);
  const Icon = ICON[preference];

  return (
    <IconButton
      label={copy.themeLabel(names[preference], names[next])}
      onClick={() => setThemePreference(next)}
      data-theme-preference={preference}
      {...props}
    >
      <Icon />
    </IconButton>
  );
}
