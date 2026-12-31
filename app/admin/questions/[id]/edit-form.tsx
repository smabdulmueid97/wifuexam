"use client";

import { useActionState } from "react";
import { deleteQuestion, saveQuestion } from "@/app/admin/actions";
import { AdminNav } from "@/components/admin-nav";

export interface Question {
  id: string;
  exam_type: "bcs" | "other";
  stem: string;
  options: string[];
  correct_index: number | null;
  exam_name: string;
  organisation: string;
  year: number | null;
  page: number | null;
  number: number | null;
  status: "live" | "review";
  review_note: string;
}

export function EditForm({ question: q }: { question: Question }) {
  const [state, save, saving] = useActionState(saveQuestion.bind(null, q.id), { error: null });
  const [, remove, removing] = useActionState(deleteQuestion.bind(null, q.id), { error: null });
  const busy = saving || removing;
  const source = [
    q.organisation,
    q.exam_name,
    q.year,
    q.page !== null && `page ${q.page}`,
    q.number !== null && `question ${q.number}`,
  ].filter(Boolean);
  return (
    <>
      <AdminNav />
      <h1 className="text-xl font-semibold">Edit question</h1>
      <p className="mt-1 text-sm muted">{source.join(" · ")}</p>
      {q.review_note && <p className="mt-2 text-sm text-red-700">Needs fixing: {q.review_note}</p>}

      <form action={save} className="mt-6 space-y-6">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Question</span>
          <textarea name="stem" required rows={4} defaultValue={q.stem} className="input" />
        </label>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Options (mark the right answer)</legend>
          <div className="space-y-2">
            {q.options.map((option, i) => (
              <div key={i} className="flex items-center gap-3">
                <input
                  type="radio"
                  name="correct"
                  value={i}
                  required
                  defaultChecked={q.correct_index === i}
                  aria-label={`Option ${"ABCD"[i]} is right`}
                  className="size-5 shrink-0 accent-neutral-900"
                />
                <input
                  name="option"
                  required
                  defaultValue={option}
                  aria-label={`Option ${"ABCD"[i]}`}
                  className="input"
                />
              </div>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Exam</span>
          <select name="exam_type" defaultValue={q.exam_type} className="input">
            <option value="bcs">BCS</option>
            <option value="other">Other government jobs</option>
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_7rem]">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Company</span>
            <input
              name="organisation"
              defaultValue={q.organisation}
              maxLength={200}
              className="input"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Position</span>
            <input name="exam_name" defaultValue={q.exam_name} maxLength={200} className="input" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Year</span>
            <input
              name="year"
              type="number"
              min={1950}
              max={2100}
              defaultValue={q.year ?? ""}
              className="input"
            />
          </label>
        </div>
        {state.error && (
          <p role="alert" className="text-red-700">
            {state.error}
          </p>
        )}
        <button className="btn" disabled={busy}>
          {q.status === "review" ? "Save and add to exams" : "Save"}
        </button>
      </form>

      <details className="mt-12 border-t border-neutral-200 pt-6 text-sm">
        <summary className="link">Delete this question</summary>
        <form action={remove} className="mt-4">
          <p className="mb-3">This cannot be undone.</p>
          <button className="btn-light text-red-700" disabled={busy}>
            Delete
          </button>
        </form>
      </details>
    </>
  );
}
