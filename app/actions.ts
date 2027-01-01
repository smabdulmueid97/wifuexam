"use server";

import { redirect } from "next/navigation";
import { explainWithGemini, GeminiError } from "@/lib/gemini";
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
    p_part: String(form.get("part") ?? ""),
  });
  if (error) {
    console.error("wifu_start_exam failed", error.code, error.message);
    return {
      error: error.message.includes("not_enough_questions")
        ? "No new questions are left here. Choose something else in Settings."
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

export async function deleteExam(id: string): Promise<{ ok: boolean }> {
  const supabase = await requireUser("/");
  const { error } = await supabase.rpc("wifu_delete_exam", { p_id: id });
  if (error) console.error("wifu_delete_exam failed", error.code, error.message);
  return { ok: !error };
}

export async function resetProgress(): Promise<{ ok: boolean }> {
  const supabase = await requireUser("/settings");
  const { error } = await supabase.rpc("wifu_reset");
  if (error) console.error("wifu_reset failed", error.code, error.message);
  return { ok: !error };
}

/** Explains a question from one of the user's finished exams. */
export async function explainQuestion(id: string): Promise<{ text?: string; error?: string }> {
  const supabase = await requireUser("/");
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: "Explanations are not switched on yet." };
  const failed = { error: "The explanation did not load. Please try again." };

  const { data, error } = await supabase.rpc("wifu_explain", { p_question: id });
  if (error) {
    if (error.message.includes("daily_limit"))
      return { error: "You have used today's explanations. Please try again tomorrow." };
    console.error("wifu_explain failed", error.code, error.message);
    return failed;
  }
  if (data.explanation) return { text: data.explanation };
  try {
    const text = await explainWithGemini(key, data);
    // If somebody else's explanation was saved first, everybody gets that one.
    const saved = await supabase.rpc("wifu_share_explanation", {
      p_question: id,
      p_version: data.version,
      p_text: text,
      p_secret: process.env.EXPLANATION_SECRET ?? "",
    });
    if (saved.error) console.error("wifu_share_explanation failed", saved.error.message);
    return { text: saved.data ?? text };
  } catch (e) {
    console.error("Explanation failed", e);
    if (e instanceof GeminiError) return { error: e.reason };
    if (e instanceof Error && e.name === "TimeoutError")
      return { error: "Gemini took too long. Please try again." };
    return failed;
  }
}
