"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase";

export interface FormState {
  error: string | null;
}

export async function startExam(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser("/");
  const { data: id, error } = await supabase.rpc("wifu_start_exam", {
    p_subject: String(form.get("subject")),
    p_marks: Number(form.get("marks")),
    p_negative: Number(form.get("negative")),
  });
  if (error) {
    console.error("wifu_start_exam failed", error.code, error.message);
    return {
      error: error.message.includes("not_enough_questions")
        ? "No new questions are left in this subject."
        : "The exam could not start. Please try again.",
    };
  }
  redirect(`/exam/${id}`);
}

export async function retakeExam(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await requireUser("/");
  const { data: id, error } = await supabase.rpc("wifu_retake_exam", {
    p_id: String(form.get("id")),
  });
  if (error) {
    console.error("wifu_retake_exam failed", error.code, error.message);
    return { error: "The exam could not start. Please try again." };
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
