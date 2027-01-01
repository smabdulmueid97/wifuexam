import Link from "next/link";
import { cookies } from "next/headers";
import { examTitle, formatScore, POOLS, type ExamChoice, type Paper, type Pool } from "@/lib/exam";
import { parseSettings, SETTINGS_COOKIE } from "@/lib/settings";
import { getSession, throwDbError } from "@/lib/supabase";
import { StartForm } from "./start-form";

interface PastExam {
  id: string;
  exam_type: ExamChoice;
  organisation: string;
  exam_name: string;
  year: number | null;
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

export default async function Home({ searchParams }: { searchParams: Promise<{ pool?: string }> }) {
  const { pool } = await searchParams;
  const { supabase, userId } = await getSession();
  const [counts, papers, attempts] = await Promise.all([
    userId ? null : supabase.rpc("wifu_exam_counts"),
    userId ? supabase.rpc("wifu_filters") : null,
    userId
      ? supabase
          .from("wifu_attempts")
          .select(
            "id, exam_type, organisation, exam_name, year, marks, score, started_at, submitted_at",
          )
          .order("started_at", { ascending: false })
          .limit(10)
      : null,
  ]);
  throwDbError(counts?.error ?? null);
  throwDbError(papers?.error ?? null);
  throwDbError(attempts?.error ?? null);
  const { bcs, other } = (counts?.data ?? { bcs: 0, other: 0 }) as { bcs: number; other: number };
  const past = (attempts?.data ?? []) as PastExam[];

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Take mock exams with wifuexam
      </h1>
      {!userId && (
        <p className="mt-3 text-lg muted">Pick your marks, take the exam, see your mistakes.</p>
      )}

      {userId ? (
        <StartForm
          papers={(papers?.data ?? []) as Paper[]}
          initial={parseSettings((await cookies()).get(SETTINGS_COOKIE)?.value)}
          onlyPool={pool && Object.hasOwn(POOLS, pool) ? (pool as Pool) : null}
        />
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
                  <span className="flex-1">{examTitle(e)}</span>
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
