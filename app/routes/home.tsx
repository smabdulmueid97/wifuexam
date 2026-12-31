import { useState } from "react";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { GoogleButton } from "~/components/google-button";
import {
  assertSameOrigin,
  getSupabase,
  getUser,
  requireUser,
  throwDbError,
} from "~/lib/auth.server";
import { EXAM_TYPES, MARKS, type ExamChoice } from "~/lib/exam";
import type { Route } from "./+types/home";

interface PastExam {
  id: string;
  exam_type: ExamChoice;
  marks: number;
  correct: number;
  started_at: string;
  submitted_at: string | null;
}

export async function loader({ context }: Route.LoaderArgs) {
  const supabase = getSupabase(context);
  const signedIn = getUser(context) !== null;
  const [counts, past] = await Promise.all([
    supabase.rpc("exam_counts"),
    signedIn
      ? supabase
          .from("attempts")
          .select("id, exam_type, marks, correct, started_at, submitted_at")
          .order("started_at", { ascending: false })
          .limit(10)
      : null,
  ]);
  throwDbError(counts.error);
  throwDbError(past?.error ?? null);
  const { bcs, other } = counts.data as { bcs: number; other: number };
  return {
    signedIn,
    counts: { bcs, other, all: bcs + other },
    past: (past?.data ?? []) as PastExam[],
  };
}

export async function action({ request, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  requireUser(context, request);
  const form = await request.formData();
  const { data: id, error } = await getSupabase(context).rpc("start_exam", {
    p_type: String(form.get("type")),
    p_marks: Number(form.get("marks")),
  });
  if (error) {
    console.error("start_exam failed", error.code, error.message);
    return data(
      {
        error: error.message.includes("not_enough_questions")
          ? "There are not enough questions for that many marks yet. Choose fewer."
          : "The exam could not start. Please try again.",
      },
      { status: 400 },
    );
  }
  throw redirect(`/exam/${id}`);
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 px-3 py-2 text-center hover:border-neutral-900 has-checked:border-neutral-900 has-checked:bg-neutral-900 has-checked:text-white has-disabled:pointer-events-none has-disabled:opacity-30 has-focus-visible:outline-2 has-focus-visible:outline-offset-2";

export default function Home({ loaderData, actionData }: Route.ComponentProps) {
  const { signedIn, counts, past } = loaderData;
  const busy = useNavigation().state !== "idle";
  const [type, setType] = useState<ExamChoice>("bcs");
  const [marks, setMarks] = useState(20);

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Practise for BCS and government job exams
      </h1>
      <p className="mt-3 text-lg muted">
        Real questions from past papers. Pick your marks, take the exam, see your mistakes.
      </p>

      {!signedIn ? (
        <div className="mt-8">
          <GoogleButton />
          {counts.all > 0 && (
            <p className="mt-6 text-sm muted">
              {counts.bcs.toLocaleString("en")} BCS questions and{" "}
              {counts.other.toLocaleString("en")} from other government exams.
            </p>
          )}
        </div>
      ) : (
        <Form method="post" className="mt-10 space-y-8">
          <fieldset>
            <legend className="mb-3 font-medium">Exam</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(EXAM_TYPES) as ExamChoice[]).map((key) => (
                <label key={key} className={choice}>
                  <input
                    type="radio"
                    name="type"
                    value={key}
                    checked={type === key}
                    onChange={() => setType(key)}
                    className="sr-only"
                  />
                  {EXAM_TYPES[key]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-3 font-medium">Marks</legend>
            <div className="grid grid-cols-5 gap-2">
              {MARKS.map((m) => (
                <label key={m} className={choice}>
                  <input
                    type="radio"
                    name="marks"
                    value={m}
                    checked={marks === m}
                    disabled={m > counts[type]}
                    onChange={() => setMarks(m)}
                    className="sr-only"
                  />
                  {m}
                </label>
              ))}
            </div>
          </fieldset>
          {actionData?.error && (
            <p role="alert" className="text-red-700">
              {actionData.error}
            </p>
          )}
          <div>
            <button className="btn w-full sm:w-auto" disabled={busy || marks > counts[type]}>
              Start exam
            </button>
            <p className="mt-3 text-sm muted">
              {marks > counts[type]
                ? "There are not enough questions for that many marks yet."
                : `${marks} questions, ${marks} minutes. No negative marking.`}
            </p>
          </div>
        </Form>
      )}

      {past.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-2 font-medium">Your exams</h2>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {past.map((e) => (
              <li key={e.id}>
                <Link to={`/exam/${e.id}`} className="flex gap-4 py-3 hover:underline">
                  <span className="flex-1">{EXAM_TYPES[e.exam_type]}</span>
                  <span className="muted">{dateFormat.format(new Date(e.started_at))}</span>
                  <span className="w-20 text-right font-medium">
                    {e.submitted_at ? `${e.correct} / ${e.marks}` : "Continue"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
