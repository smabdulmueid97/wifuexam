import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ExamMenu } from "@/components/exam-menu";
import { examTitle, formatScore, type SubjectChoice, type Unseen } from "@/lib/exam";
import { parseSettings, SETTINGS_COOKIE } from "@/lib/settings";
import { getSession, throwDbError } from "@/lib/supabase";
import { StartForm } from "./start-form";

interface PastExam {
  id: string;
  subject: SubjectChoice;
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

let total: { count: number; until: number } | undefined;

/** The same for every visitor, so it is counted at most once an hour. */
async function QuestionCount() {
  if (!total || total.until < Date.now()) {
    const { data, error } = await (await getSession()).supabase.rpc("wifu_parts");
    // The page is fine without the number.
    if (error) console.error("wifu_parts failed", error.code, error.message);
    const count = Object.values((data ?? {}) as Unseen).reduce((n, p) => n + (p[""] ?? 0), 0);
    if (count === 0) return null;
    total = { count, until: Date.now() + 3_600_000 };
  }
  return <>{total.count.toLocaleString("en")} questions.</>;
}

function Welcome() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        Take mock exams with wifuexam
      </h1>
      <p className="mt-3 text-lg muted">Pick your marks, take the exam, see your mistakes.</p>
      <div className="mt-8">
        <Link href="/login" className="btn">
          Sign in to start
        </Link>
        <p className="mt-6 min-h-5 text-sm muted">
          <Suspense fallback={null}>
            <QuestionCount />
          </Suspense>
        </p>
      </div>
    </>
  );
}

export default async function Home() {
  const { supabase, userId } = await getSession();
  if (!userId) return <Welcome />;
  const [subjects, attempts] = await Promise.all([
    supabase.rpc("wifu_parts"),
    supabase
      .from("wifu_attempts")
      .select("id, subject, organisation, exam_name, year, marks, score, started_at, submitted_at")
      .order("started_at", { ascending: false }),
  ]);
  throwDbError(subjects.error);
  throwDbError(attempts.error);
  const past = (attempts.data ?? []) as PastExam[];

  return (
    <>
      <StartForm
        unseen={(subjects.data ?? {}) as Unseen}
        initial={parseSettings((await cookies()).get(SETTINGS_COOKIE)?.value)}
      />

      {past.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-2 font-medium">Your exams</h2>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {past.map((e) => (
              <li key={e.id} className="flex items-center gap-2 py-1">
                <Link
                  href={`/exam/${e.id}`}
                  prefetch={false}
                  className="flex flex-1 gap-4 py-1 hover:underline"
                >
                  <span className="flex-1">{examTitle(e)}</span>
                  <span className="muted">{dateFormat.format(new Date(e.started_at))}</span>
                  <span className="w-24 text-right font-medium">
                    {e.submitted_at ? `${formatScore(e.score)} / ${e.marks}` : "Continue"}
                  </span>
                </Link>
                <ExamMenu id={e.id} title={examTitle(e)} finished={e.submitted_at !== null} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
