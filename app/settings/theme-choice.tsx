"use client";

import { useEffect, useState } from "react";
import { Choices } from "@/components/choices";

const THEMES = { light: "Light", dark: "Dark", device: "Same as device" } as const;
type Theme = keyof typeof THEMES;

export function ThemeChoice() {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("theme");
    } catch {
      // Storage is blocked.
    }
    setTheme(saved === "dark" || saved === "light" ? saved : "device");
  }, []);

  function choose(next: Theme) {
    setTheme(next);
    const dark =
      next === "device" ? matchMedia("(prefers-color-scheme: dark)").matches : next === "dark";
    document.documentElement.classList.toggle("dark", dark);
    try {
      if (next === "device") localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      // Storage is blocked: the choice lasts until the page reloads.
    }
  }
  return (
    <Choices
      legend="Theme"
      name="theme"
      options={Object.keys(THEMES) as Theme[]}
      value={theme}
      onChange={choose}
      label={(key) => THEMES[key]}
      columns="grid-cols-3"
    />
  );
}
