"use client";

import { useState, useTransition } from "react";
import { resetProgress } from "@/app/actions";

export function ResetButton() {
  const [busy, start] = useTransition();
  const [failed, setFailed] = useState(false);

  function reset() {
    if (!confirm("Delete all your exams, results and revision? This cannot be undone.")) return;
    start(async () => {
      try {
        const { ok } = await resetProgress();
        setFailed(!ok);
        if (!ok) return;
        try {
          // Answers of unfinished exams.
          for (const key of Object.keys(localStorage))
            if (key.startsWith("exam:")) localStorage.removeItem(key);
        } catch {
          // Storage is blocked, so nothing was saved.
        }
        location.assign("/"); // A full load, so no old page is shown.
      } catch {
        setFailed(true);
      }
    });
  }
  return (
    <div>
      <h2 className="font-medium">Reset progress</h2>
      <p className="mt-1 mb-3 text-sm muted">
        Deletes all your exams, results and revision, so every question is new again.
      </p>
      <button type="button" className="btn-light text-red-700" onClick={reset} disabled={busy}>
        {busy ? "Resetting…" : "Reset all progress"}
      </button>
      {failed && !busy && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          The reset did not work. Please try again.
        </p>
      )}
    </div>
  );
}
