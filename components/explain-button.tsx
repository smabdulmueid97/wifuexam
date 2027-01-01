"use client";

import { useState, useTransition } from "react";
import { explainQuestion } from "@/app/actions";

/** Shows the AI explanation of a question, or a button that asks for it if there is none yet. */
export function ExplainButton({ questionId, saved }: { questionId: string; saved: string | null }) {
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ text?: string; error?: string }>({
    text: saved ?? undefined,
  });

  function explain() {
    start(async () => {
      try {
        setResult(await explainQuestion(questionId));
      } catch {
        setResult({ error: "The explanation did not load. Please try again." });
      }
    });
  }
  return (
    <div className="mt-3 px-4" aria-live="polite">
      {result.text ? (
        <div className="rounded-lg bg-neutral-100 px-4 py-3 text-sm">
          <p className="whitespace-pre-line">{result.text}</p>
          <p className="mt-2 text-xs muted"></p>
        </div>
      ) : (
        <button type="button" className="btn-light text-sm" onClick={explain} disabled={busy}>
          {busy ? "Explaining…" : "Explain"}
        </button>
      )}
      {result.error && !busy && <p className="mt-2 text-sm text-red-700">{result.error}</p>}
    </div>
  );
}
