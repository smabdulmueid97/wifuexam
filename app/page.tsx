import Link from "next/link";
import { EXAM_TYPES, formatScore, type ExamChoice } from "@/lib/exam";
import { getSession, throwDbError } from "@/lib/supabase";
import { StartForm } from "./start-form";

interface PastExam {
  id: string;
  exam_type: ExamChoice;
  marks: number;
  score: number;
  started_at: string;
  submitted_at: string | null;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

export default async function Home() {
  const { supabase, userId } = await getSession();
  const [counts, attempts] = await Promise.all([
    supabase.rpc("wifu_exam_counts"),
    userId
      ? supabase
          .from("wifu_attempts")
          .select("id, exam_type, marks, score, started_at, submitted_at")
          .order("started_at", { ascending: false })
          .limit(10)
      : null,
  ]);
  throwDbError(counts.error);
  throwDbError(attempts?.error ?? null);
  const { bcs, other } = counts.data as { bcs: number; other: number };
  const past = (attempts?.data ?? []) as PastExam[];

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Practise for BCS and job exams
      </h1>
      <p className="mt-3 text-lg muted">
        Real questions from past papers. Pick your marks, take the exam, see your mistakes.
      </p>

      {userId ? (
        <StartForm counts={{ bcs, other, all: bcs + other }} />
      ) : (
        <div className="mt-8">
          <Link href="/login" className="btn">
            Sign in to start
          </Link>
          {bcs + other > 0 && (
            <p className="mt-6 text-sm muted">{(bcs + other).toLocaleString("en")} questions.</p>
          )}
        </div>
      )}

      {past.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-2 font-medium">Your exams</h2>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {past.map((e) => (
              <li key={e.id}>
                <Link href={`/exam/${e.id}`} className="flex gap-4 py-3 hover:underline">
                  <span className="flex-1">{EXAM_TYPES[e.exam_type]}</span>
                  <span className="muted">{dateFormat.format(new Date(e.started_at))}</span>
                  <span className="w-24 text-right font-medium">
                    {e.submitted_at ? `${formatScore(e.score)} / ${e.marks}` : "Continue"}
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
