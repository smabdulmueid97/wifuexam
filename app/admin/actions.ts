"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/actions";
import type { ImportRow } from "@/lib/csv";
import { SUBJECTS, type Subject } from "@/lib/subjects";
import { requireAdmin } from "@/lib/supabase";

/** Deletes up to one page of questions. */
export async function deleteQuestions(ids: string[]): Promise<FormState> {
  const supabase = await requireAdmin();
  const parsed = z.array(z.uuid()).min(1).max(100).safeParse(ids);
  if (!parsed.success) return { error: "Choose the questions to delete." };
  const { error } = await supabase.from("wifu_questions").delete().in("id", parsed.data);
  if (error) {
    console.error("Deleting questions failed", error.code, error.message);
    return { error: "The questions could not be deleted. Please try again." };
  }
  revalidatePath("/admin");
  return { error: null };
}

const rowSchema = z.object({
  subject: z.enum(Object.keys(SUBJECTS) as [Subject, ...Subject[]]),
  subject_guessed: z.boolean(),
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

export interface Saved {
  added: number;
  updated: number;
  kept: number;
}

/** Saves one batch of CSV rows. */
export async function importRows(
  batch: ImportRow[],
): Promise<{ saved: Saved | null; error: string | null }> {
  const supabase = await requireAdmin();
  const rows = z.array(rowSchema).min(1).max(500).safeParse(batch);
  if (!rows.success) {
    return { saved: null, error: rows.error.issues[0]?.message ?? "Invalid question." };
  }
  const { data, error } = await supabase.rpc("wifu_import_questions", { p_rows: rows.data });
  if (error) {
    console.error("wifu_import_questions failed", error.code, error.message);
    return {
      saved: null,
      error: "The upload stopped partway. Upload the same file again to finish.",
    };
  }
  return { saved: data as Saved, error: null };
}
