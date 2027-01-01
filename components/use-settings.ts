"use client";

import { useEffect, useState } from "react";
import { parseSettings, SETTINGS_COOKIE, type ExamSettings } from "@/lib/settings";

function readCookie(): ExamSettings {
  const entry = document.cookie.split("; ").find((c) => c.startsWith(`${SETTINGS_COOKIE}=`));
  try {
    return parseSettings(entry && decodeURIComponent(entry.slice(SETTINGS_COOKIE.length + 1)));
  } catch {
    return parseSettings(undefined);
  }
}

/** The saved exam settings, and a function that changes and saves some of them. */
export function useSettings(initial: ExamSettings) {
  const [settings, setSettings] = useState(initial);
  // The server's copy may be from a cached page, so the cookie has the last word.
  useEffect(() => setSettings(readCookie()), []);

  function update(change: Partial<ExamSettings>) {
    const next = { ...settings, ...change };
    setSettings(next);
    document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; path=/; max-age=31536000; samesite=lax`;
  }
  return [settings, update] as const;
}
