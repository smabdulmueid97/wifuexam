"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { speechParts, type SpeechPart } from "@/lib/speech";

const LANGUAGE = { "bn-BD": "Bangla", "zh-CN": "Chinese", "de-DE": "German", "en-US": "English" };

/** The button that is playing. One for the whole page, so only one text plays at a time. */
let playing: string | null = null;
const listeners = new Set<() => void>();
function setPlaying(id: string | null) {
  playing = id;
  listeners.forEach((tell) => tell());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function stop() {
  setPlaying(null);
  speechSynthesis.cancel();
}

/** A light, lively anime-girl sound. 1 is normal for both. */
const PITCH = 1.6;
const RATE = 1.25;

/** Female voices of Windows, Edge, Chrome and Apple, the lightest and youngest first. */
const FEMALE = [
  ...["Ana", "Xiaoyi", "Nabanita", "Tanishaa", "Amala", "Aria", "Jenny", "Xiaoxiao", "Katja"],
  ...["Google", "Zira", "Yaoyao", "Huihui", "Hedda", "Samantha", "Tingting", "Ting-Ting", "Anna"],
];

/** The best voice for a language. Android writes "bn_BD" instead of "bn-BD". */
function voiceFor(lang: SpeechPart["lang"]) {
  const code = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const rank = (v: SpeechSynthesisVoice) => {
    const words = v.name.split(/[^\p{L}-]+/u);
    const place = FEMALE.findIndex((name) => words.includes(name));
    const known = place === -1 ? FEMALE.length : place;
    return known * 2 + (code(v) === lang.toLowerCase() ? 0 : 1);
  };
  return speechSynthesis
    .getVoices()
    .filter((v) => code(v).split("-")[0] === lang.slice(0, 2))
    .sort((a, b) => rank(a) - rank(b))[0];
}

/** Reads a text aloud. Pressing it again stops. */
export function SpeakButton({
  text,
  german = false,
  label,
}: {
  text: string;
  german?: boolean;
  label: string;
}) {
  const id = useId();
  const [problem, setProblem] = useState("");
  const active = useSyncExternalStore(
    subscribe,
    () => playing === id,
    () => false,
  );
  useEffect(() => {
    // Chrome loads its voices only after the first request.
    if ("speechSynthesis" in window) speechSynthesis.getVoices();
    return () => {
      if (playing === id) stop();
    };
  }, [id]);

  function press() {
    if (!("speechSynthesis" in window)) return setProblem("This browser cannot read aloud.");
    const wasActive = playing === id;
    stop();
    if (wasActive) return;

    const parts = speechParts(text, german);
    // An empty list means that the browser has not said which voices it has.
    const known = speechSynthesis.getVoices().length > 0;
    const missing = known ? parts.find((p) => !voiceFor(p.lang)) : undefined;
    setProblem(missing ? `No ${LANGUAGE[missing.lang]} voice on this device.` : "");
    const readable = parts.filter((p) => !known || voiceFor(p.lang));
    if (readable.length === 0) return;

    setPlaying(id);
    readable.forEach((part, i) => {
      const speech = new SpeechSynthesisUtterance(part.text);
      speech.lang = part.lang;
      speech.voice = voiceFor(part.lang) ?? null;
      speech.pitch = PITCH;
      speech.rate = RATE;
      speech.onerror = (e) => {
        // Stopping also counts as an error, and by then another button may be playing.
        if (e.error !== "canceled" && e.error !== "interrupted" && playing === id) stop();
      };
      if (i === readable.length - 1) {
        speech.onend = () => {
          if (playing === id) setPlaying(null);
        };
      }
      speechSynthesis.speak(speech);
    });
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={press}
        aria-label={active ? "Stop reading" : label}
        title={active ? "Stop" : "Read aloud"}
        className="inline-flex size-9 items-center justify-center rounded-lg opacity-60 hover:bg-neutral-100 hover:text-neutral-900 hover:opacity-100"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" aria-hidden>
          {active ? (
            <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
          ) : (
            <path
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"
            />
          )}
        </svg>
      </button>
      {problem && (
        <span role="status" className="text-xs font-normal text-red-700">
          {problem}
        </span>
      )}
    </span>
  );
}
