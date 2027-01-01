"use client";

import { useEffect, useState } from "react";
import { matches, type Paper } from "@/lib/exam";
import {
  ANY_PAPER,
  parseSettings,
  serializeSettings,
  SETTINGS_COOKIE,
  type ExamSettings,
} from "@/lib/settings";

function readCookie(): ExamSettings {
  const entry = document.cookie.split("; ").find((c) => c.startsWith(`${SETTINGS_COOKIE}=`));
  try {
    return parseSettings(entry && decodeURIComponent(entry.slice(SETTINGS_COOKIE.length + 1)));
  } catch {
    return parseSettings(undefined);
  }
}

/** The saved exam settings, and a function that changes and saves some of them. */
export function useSettings(initial: ExamSettings, papers: Paper[]) {
  const [saved, setSaved] = useState(initial);
  // The server's copy may be from a cached page, so the cookie has the last word.
  useEffect(() => setSaved(readCookie()), []);

  // A saved paper that no longer exists counts as "any".
  const settings = papers.some((p) => matches(p, saved.paper))
    ? saved
    : { ...saved, paper: ANY_PAPER };

  function update(change: Partial<ExamSettings>) {
    const next = { ...settings, ...change };
    setSaved(next);
    document.cookie = `${SETTINGS_COOKIE}=${encodeURIComponent(serializeSettings(next))}; path=/; max-age=31536000; samesite=lax`;
  }
  return [settings, update] as const;
}
