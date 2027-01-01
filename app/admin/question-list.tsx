"use client";

import { useState, useTransition } from "react";
import { deleteQuestions } from "./actions";

export interface ListedQuestion {
  id: string;
  stem: string;
  source: string;
  review_note: string;
}

export function QuestionList({ questions }: { questions: ListedQuestion[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function remove() {
    const many = picked.length === 1 ? "this question" : `these ${picked.length} questions`;
    if (!confirm(`Delete ${many}? This also removes them from past exams and cannot be undone.`)) {
      return;
    }
    startTransition(async () => {
      try {
        const result = await deleteQuestions(picked);
        setError(result.error);
        if (!result.error) setPicked([]);
      } catch {
        setError("The questions could not be deleted. Please try again.");
      }
    });
  }

  return (
    <>
      <div className="mt-6 flex items-center justify-between gap-4">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={picked.length === questions.length}
            onChange={(e) => setPicked(e.target.checked ? questions.map((q) => q.id) : [])}
            className="size-4 accent-neutral-900"
          />
          Select all on this page
        </label>
        <button
          type="button"
          className="btn-light text-red-700"
          disabled={busy || picked.length === 0}
          onClick={remove}
        >
          {busy ? "Deleting…" : `Delete (${picked.length})`}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-red-700">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-neutral-200">
        {questions.map((q) => (
          <li key={q.id}>
            <label className="flex cursor-pointer gap-3 py-3">
              <input
                type="checkbox"
                checked={picked.includes(q.id)}
                onChange={(e) =>
                  setPicked(
                    e.target.checked ? [...picked, q.id] : picked.filter((id) => id !== q.id),
                  )
                }
                className="mt-1 size-4 shrink-0 accent-neutral-900"
              />
              <span className="min-w-0">
                <span className="line-clamp-2">{q.stem}</span>
                <span className="mt-1 block text-sm muted">
                  {q.source}
                  {q.review_note && <span className="text-red-700"> ({q.review_note})</span>}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
