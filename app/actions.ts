"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase";

export interface FormState {
  error: string | null;
}

export async function startExam(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser("/");
  const { data: id, error } = await supabase.rpc("wifu_start_exam", {
    p_type: String(form.get("type")),
    p_marks: Number(form.get("marks")),
    p_negative: Number(form.get("negative")),
    p_pool: String(form.get("pool")),
    p_repeat: Number(form.get("repeat")),
    p_organisation: String(form.get("organisation") ?? ""),
    p_exam_name: String(form.get("exam_name") ?? ""),
    p_year: Number(form.get("year")) || null,
  });
  if (error) {
    console.error("wifu_start_exam failed", error.code, error.message);
    return {
      error: error.message.includes("not_enough_questions")
        ? "No questions match these choices."
        : "The exam could not start. Please try again.",
    };
  }
  redirect(`/exam/${id}`);
}

export async function submitExam(
  id: string,
  answers: Record<string, number>,
): Promise<{ ok: boolean }> {
  const supabase = await requireUser(`/exam/${id}`);
  const { error } = await supabase.rpc("wifu_submit_exam", { p_id: id, p_answers: answers });
  if (error) console.error("wifu_submit_exam failed", error.code, error.message);
  return { ok: !error };
}
