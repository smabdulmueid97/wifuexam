"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/actions";
import type { ImportRow } from "@/lib/csv";
import { requireAdmin, throwDbError } from "@/lib/supabase";

const schema = z.object({
  stem: z.string().trim().min(1).max(4000),
  options: z.array(z.string().trim().min(1).max(1000)).length(4),
  correct_index: z.coerce.number().int().min(0).max(3),
  exam_type: z.enum(["bcs", "other"]),
  organisation: z.string().trim().max(200),
  exam_name: z.string().trim().max(200),
  year: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1950).max(2100)]),
});

export async function saveQuestion(id: string, _: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireAdmin();
  const parsed = schema.safeParse({
    stem: form.get("stem"),
    options: form.getAll("option"),
    correct_index: form.get("correct") ?? undefined,
    exam_type: form.get("exam_type"),
    organisation: form.get("organisation"),
    exam_name: form.get("exam_name"),
    year: form.get("year"),
  });
  if (!parsed.success) {
    return { error: "Fill in the question and all four options, and mark the right one." };
  }
  const before = await supabase.from("wifu_questions").select("status").eq("id", id).single();
  throwDbError(before.error);
  const { error } = await supabase
    .from("wifu_questions")
    .update({ ...parsed.data, status: "live", review_note: "", edited: true })
    .eq("id", id);
  throwDbError(error);
  redirect(before.data?.status === "review" ? "/admin?status=review" : "/admin");
}

export async function deleteQuestion(id: string, _: FormState): Promise<FormState> {
  const supabase = await requireAdmin();
  const { error } = await supabase.from("wifu_questions").delete().eq("id", id);
  throwDbError(error);
  redirect("/admin");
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
