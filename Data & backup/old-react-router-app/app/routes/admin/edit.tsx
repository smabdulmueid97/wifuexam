import { data, Form, redirect, useNavigation } from "react-router";
import { z } from "zod";
import { AdminNav } from "~/components/admin-nav";
import { assertSameOrigin, requireAdmin, throwDbError } from "~/lib/auth.server";
import type { Route } from "./+types/edit";

interface Question {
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

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const supabase = await requireAdmin(context, request);
  const { data: question, error } = await supabase
    .from("questions")
    .select("*")
    .eq("id", params.id)
    .single();
  throwDbError(error);
  return { question: question as Question };
}

const schema = z.object({
  stem: z.string().trim().min(1).max(4000),
  options: z.array(z.string().trim().min(1).max(1000)).length(4),
  correct_index: z.coerce.number().int().min(0).max(3),
  exam_type: z.enum(["bcs", "other"]),
});

export async function action({ request, params, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  const supabase = await requireAdmin(context, request);
  const form = await request.formData();

  if (form.get("intent") === "delete") {
    const { error } = await supabase.from("questions").delete().eq("id", params.id);
    throwDbError(error);
    throw redirect("/admin");
  }

  const parsed = schema.safeParse({
    stem: form.get("stem"),
    options: form.getAll("option"),
    correct_index: form.get("correct") ?? undefined,
    exam_type: form.get("exam_type"),
  });
  if (!parsed.success) {
    return data(
      { error: "Fill in the question and all four options, and mark the right one." },
      { status: 400 },
    );
  }
  const { data: before, error } = await supabase
    .from("questions")
    .select("status")
    .eq("id", params.id)
    .single();
  throwDbError(error);
  const update = await supabase
    .from("questions")
    .update({ ...parsed.data, status: "live", review_note: "", edited: true })
    .eq("id", params.id);
  throwDbError(update.error);
  throw redirect(before?.status === "review" ? "/admin?status=review" : "/admin");
}

export default function Edit({ loaderData, actionData }: Route.ComponentProps) {
  const { question: q } = loaderData;
  const busy = useNavigation().state !== "idle";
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

      <Form method="post" className="mt-6 space-y-6">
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
        {actionData?.error && (
          <p role="alert" className="text-red-700">
            {actionData.error}
          </p>
        )}
        <button className="btn" disabled={busy}>
          {q.status === "review" ? "Save and add to exams" : "Save"}
        </button>
      </Form>

      <details className="mt-12 border-t border-neutral-200 pt-6 text-sm">
        <summary className="link">Delete this question</summary>
        <Form method="post" className="mt-4">
          <p className="mb-3">This cannot be undone.</p>
          <button name="intent" value="delete" className="btn-light text-red-700" disabled={busy}>
            Delete
          </button>
        </Form>
      </details>
    </>
  );
}
