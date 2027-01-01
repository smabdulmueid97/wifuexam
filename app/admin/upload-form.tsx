"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { importRows, type Saved } from "@/app/admin/actions";
import { SUBJECTS, type Subject } from "@/lib/subjects";
import { parseQuestions, REQUIRED_COLUMNS, type ImportRow } from "@/lib/csv";

const BATCH = 250;
const KEYS = ["added", "updated", "kept"] as const;

export function UploadForm() {
  const router = useRouter();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ saved: Saved | null; error: string | null }>();
  const review = rows.filter((r) => r.status === "review").length;
  const perSubject = (Object.keys(SUBJECTS) as Subject[])
    .map((key) => ({ key, count: rows.filter((r) => r.subject === key).length }))
    .filter((s) => s.count > 0);

  async function read(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setRows([]);
    setResult(undefined);
    try {
      // "fatal" rejects files that are not UTF-8, which would otherwise ruin the Bangla text.
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const parsed = parseQuestions(text);
      setError(parsed.error);
      setRows(parsed.rows);
    } catch {
      setError('This file is not UTF-8. In Excel, save it as "CSV UTF-8 (Comma delimited)".');
    }
    input.value = ""; // Lets the same file be chosen again after it is corrected.
  }

  /** Sends the rows in batches. If it stops halfway, uploading the same file again is safe. */
  async function upload() {
    setBusy(true);
    setResult(undefined);
    const total: Saved = { added: 0, updated: 0, kept: 0 };
    let error: string | null = null;
    try {
      for (let i = 0; i < rows.length && !error; i += BATCH) {
        const res = await importRows(rows.slice(i, i + BATCH));
        error = res.error;
        if (res.saved) for (const key of KEYS) total[key] += res.saved[key];
      }
    } catch {
      error = "The upload stopped partway. Upload the same file again to finish.";
    }
    setResult(error ? { saved: null, error } : { saved: total, error: null });
    setBusy(false);
    router.refresh(); // Shows the new questions in the list below.
  }

  return (
    <>
      <h2 className="text-xl font-semibold">Upload CSV</h2>
      <p className="mt-2 muted">
        Upload the same file again after correcting it: questions are updated, not duplicated.
      </p>
      <label className="mt-6 flex min-h-36 cursor-pointer items-center justify-center rounded-lg border border-dashed border-neutral-400 hover:border-neutral-900 has-focus-visible:outline-2 has-disabled:opacity-40">
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(e) => void read(e.currentTarget)}
          className="sr-only"
        />
        Choose a CSV file
      </label>

      {error && (
        <p role="alert" className="mt-6 text-red-700">
          {error}
        </p>
      )}
      {rows.length > 0 && !result?.saved && (
        <div className="mt-6">
          <p>
            {rows.length.toLocaleString("en")} questions:{" "}
            {perSubject.map((s) => `${s.count.toLocaleString("en")} ${SUBJECTS[s.key]}`).join(", ")}
            .
          </p>
          {review > 0 && (
            <p className="mt-1 muted">
              {review.toLocaleString("en")} need fixing and will stay out of exams until you correct
              the CSV and upload it again.
            </p>
          )}
          <button type="button" className="mt-4 btn" onClick={() => void upload()} disabled={busy}>
            {busy ? "Uploading…" : "Upload"}
          </button>
        </div>
      )}
      {result?.error && (
        <p role="alert" className="mt-4 text-red-700">
          {result.error}
        </p>
      )}
      {result?.saved && (
        <p role="status" className="mt-6">
          Done. {result.saved.added} added, {result.saved.updated} updated
          {result.saved.kept > 0 &&
            `, ${result.saved.kept} left alone because you edited them here`}
          .{" "}
          <Link href={review > 0 ? "/admin?status=review" : "/admin"} className="link">
            {review > 0 ? "See what needs fixing" : "See questions"}
          </Link>
        </p>
      )}

      <details className="mt-6 text-sm">
        <summary className="link">CSV columns</summary>
        <p className="mt-3 muted">
          Required: {REQUIRED_COLUMNS.join(", ")}. The answer is a, b, c or d.
        </p>
        <p className="mt-2 muted">
          Optional: subject, page number, question number, position name/exam type, company name,
          year, review note. Subjects: {Object.keys(SUBJECTS).join(", ")}. Without one, the subject
          is worked out from the question. A review note is shown under the question.
        </p>
        <p className="mt-2 muted">
          German and Chinese word lists also work: word, meaning, cefr, or hanzi, pinyin, english,
          hsk_level. Each word becomes a question.
        </p>
      </details>
    </>
  );
}
