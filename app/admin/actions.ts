"use server";

import { z } from "zod";
import type { ImportRow, Problem } from "@/lib/csv";
import { CSV_PROMPT } from "@/lib/csv-prompt";
import { explainRejected } from "@/lib/gemini";
import { SUBJECTS, type Subject } from "@/lib/subjects";
import { requireAdmin } from "@/lib/supabase";

const rowSchema = z.object({
  subject: z.enum(Object.keys(SUBJECTS) as [Subject, ...Subject[]]),
  stem: z.string().min(1).max(4000),
  options: z.array(z.string().min(1).max(1000)).length(4),
  correct_index: z.number().int().min(0).max(3),
  exam_name: z.string().max(200),
  organisation: z.string().max(200),
  year: z.number().int().nullable(),
  page: z.number().int().nullable(),
  number: z.number().int().nullable(),
  review_note: z.string().max(500),
  import_key: z.string().min(1).max(10_000),
});

/** How many questions went to a subject and level or year. */
export interface Added {
  subject: Subject;
  part: string;
  n: number;
}

/** Clears what an earlier, unfinished upload left behind. */
export async function clearUpload(): Promise<{ ok: boolean }> {
  const supabase = await requireAdmin();
  const { error } = await supabase.rpc("wifu_upload_clear");
  if (error) console.error("wifu_upload_clear failed", error.code, error.message);
  return { ok: !error };
}

/** Sends a part of a file. It stays hidden until finishUpload. Returns the duplicates skipped. */
export async function uploadRows(upload: string, batch: ImportRow[]): Promise<number | null> {
  const supabase = await requireAdmin();
  const rows = z.array(rowSchema).min(1).max(500).safeParse(batch);
  if (!rows.success) return null;
  const { data, error } = await supabase.rpc("wifu_upload_rows", {
    p_upload: upload,
    p_rows: rows.data,
  });
  if (error) console.error("wifu_upload_rows failed", error.code, error.message);
  return error ? null : (data as number);
}

/** Puts all questions of a file in the exams at once. */
export async function finishUpload(upload: string, expected: number): Promise<Added[] | null> {
  const supabase = await requireAdmin();
  const { data, error } = await supabase.rpc("wifu_upload_finish", {
    p_upload: upload,
    p_expected: expected,
  });
  if (error) console.error("wifu_upload_finish failed", error.code, error.message);
  return error ? null : (data as Added[]);
}

/** More lines than this usually have the same mistakes. */
const MAX_EXPLAINED = 40;

const problemSchema = z.object({
  row: z.number().int(),
  question: z.string().max(100),
  reason: z.string().max(500),
  content: z.string().max(1200),
});

/**
 * The exact mistake of each rejected line, written by Gemini, or null if it does not answer.
 * `start` is the beginning of a file that was rejected as a whole.
 */
export async function explainProblems(
  problems: Problem[],
  whole: { error: string; start: string } | null,
): Promise<string | null> {
  await requireAdmin();
  const key = process.env.GEMINI_API_KEY;
  const rows = z.array(problemSchema).safeParse(problems.slice(0, MAX_EXPLAINED));
  if (!key || !rows.success) return null;
  const rejected = whole
    ? `The whole file. Reason: ${whole.error.slice(0, 500)}\nIts start:\n${whole.start.slice(0, 1500)}`
    : rows.data.map((p) => `Line ${p.row}. Reason: ${p.reason}. Values: ${p.content}`).join("\n");
  try {
    return await explainRejected(key, CSV_PROMPT, rejected);
  } catch (e) {
    console.error("Explaining rejected rows failed", e);
    return null;
  }
}
