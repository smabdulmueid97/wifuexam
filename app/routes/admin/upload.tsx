import { useState } from "react";
import { data, Link, useFetcher, type SubmitTarget } from "react-router";
import { z } from "zod";
import { AdminNav } from "~/components/admin-nav";
import { assertSameOrigin, requireAdmin } from "~/lib/auth.server";
import { parseQuestions, REQUIRED_COLUMNS, type ImportRow } from "~/lib/csv";
import type { Route } from "./+types/upload";

const CHUNK = 500;

export async function loader({ request, context }: Route.LoaderArgs) {
  await requireAdmin(context, request);
  return null;
}

const rowSchema = z.object({
  exam_type: z.enum(["bcs", "other"]),
  stem: z.string().min(1).max(4000),
  options: z.array(z.string().max(1000)).length(4),
  correct_index: z.number().int().min(0).max(3).nullable(),
  exam_name: z.string().max(200),
  organisation: z.string().max(200),
  year: z.number().int().nullable(),
  page: z.number().int().nullable(),
  number: z.number().int().nullable(),
  status: z.enum(["live", "review"]),
  review_note: z.string().max(500),
  import_key: z.string().min(1).max(5000),
});

interface Saved {
  added: number;
  updated: number;
  kept: number;
}

/** Saves the rows 500 at a time. If it stops halfway, uploading the same file again is safe. */
export async function action({ request, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  const supabase = await requireAdmin(context, request);
  const rows = z
    .array(rowSchema)
    .min(1)
    .max(20_000)
    .safeParse(await request.json());
  if (!rows.success) {
    const issue = rows.error.issues[0];
    return data(
      { saved: null, error: `Question ${Number(issue?.path[0] ?? 0) + 1}: ${issue?.message}` },
      { status: 400 },
    );
  }
  const total: Saved = { added: 0, updated: 0, kept: 0 };
  for (let i = 0; i < rows.data.length; i += CHUNK) {
    const { data: saved, error } = await supabase.rpc("import_questions", {
      p_rows: rows.data.slice(i, i + CHUNK),
    });
    if (error) {
      console.error("import_questions failed", error.code, error.message);
      return data(
        { saved: null, error: "The upload stopped partway. Upload the same file again to finish." },
        { status: 500 },
      );
    }
    for (const key of ["added", "updated", "kept"] as const) total[key] += (saved as Saved)[key];
  }
  return { saved: total, error: null };
}

export default function Upload() {
  const fetcher = useFetcher<typeof action>();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  // True from pressing "Upload" until another file is chosen.
  const [sent, setSent] = useState(false);
  const busy = fetcher.state !== "idle";
  const result = sent && !busy ? fetcher.data : undefined;
  const review = rows.filter((r) => r.status === "review").length;
  const bcs = rows.filter((r) => r.exam_type === "bcs").length;

  async function read(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    setRows([]);
    setSent(false);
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

  function upload() {
    setSent(true);
    void fetcher.submit(rows as unknown as SubmitTarget, {
      method: "post",
      encType: "application/json",
    });
  }

  return (
    <>
      <AdminNav />
      <h1 className="text-xl font-semibold">Upload CSV</h1>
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
            {rows.length.toLocaleString("en")} questions: {bcs.toLocaleString("en")} BCS,{" "}
            {(rows.length - bcs).toLocaleString("en")} other.
          </p>
          {review > 0 && (
            <p className="mt-1 muted">
              {review.toLocaleString("en")} need fixing and will stay out of exams until you do.
            </p>
          )}
          <button type="button" className="mt-4 btn" onClick={upload} disabled={busy}>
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
          <Link to={review > 0 ? "/admin?status=review" : "/admin"} className="link">
            {review > 0 ? "Fix questions" : "See questions"}
          </Link>
        </p>
      )}

      <details className="mt-12 text-sm">
        <summary className="link">CSV columns</summary>
        <p className="mt-3 muted">
          Required: {REQUIRED_COLUMNS.join(", ")}. The answer is a, b, c or d.
        </p>
        <p className="mt-2 muted">
          Optional: page number, question number, position name/exam type, company name, year,
          review note. Rows with BCS in the exam or company name go to BCS; the rest go to other
          government jobs. A row with a review note stays out of exams.
        </p>
      </details>
    </>
  );
}
