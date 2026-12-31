"use server";

import { redirect } from "next/navigation";
import { getSupabase, requireUser, safeNext } from "@/lib/supabase";

export interface FormState {
  error: string | null;
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const creating = form.get("mode") === "create";
  if (!email || !password) return { error: "Enter your email and password." };
  const { auth } = await getSupabase();
  const { data, error } = creating
    ? await auth.signUp({ email, password })
    : await auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Sign-in failed", error.code);
    const known: Record<string, string> = {
      invalid_credentials: "Wrong email or password.",
      user_already_exists: "That email already has an account. Sign in instead.",
      email_exists: "That email already has an account. Sign in instead.",
      weak_password: "Choose a longer password.",
      email_address_invalid: "That email address is not valid.",
    };
    return { error: known[error.code ?? ""] ?? "That did not work. Please try again." };
  }
  if (!data.session) return { error: "Check your email to confirm your account, then sign in." };
  redirect(safeNext(form.get("next")));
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
