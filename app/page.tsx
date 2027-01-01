import Link from "next/link";
import { cookies } from "next/headers";
import { RetakeButton } from "@/components/retake-button";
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

export default async function Home() {
  const { supabase, userId } = await getSession();
  const [subjects, attempts] = await Promise.all([
    supabase.rpc("wifu_subjects"),
    userId
      ? supabase
          .from("wifu_attempts")
          .select(
            "id, subject, organisation, exam_name, year, marks, score, started_at, submitted_at",
          )
          .order("started_at", { ascending: false })
      : null,
  ]);
  throwDbError(subjects.error);
  throwDbError(attempts?.error ?? null);
  const unseen = (subjects.data ?? {}) as Unseen;
  const total = Object.values(unseen).reduce((sum, n) => sum + n, 0);
  const past = (attempts?.data ?? []) as PastExam[];

  return (
    <>
      {!userId && (
        <>
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Take mock exams with wifuexam
          </h1>
          <p className="mt-3 text-lg muted">Pick your marks, take the exam, see your mistakes.</p>
        </>
      )}

      {userId ? (
        <StartForm
          unseen={unseen}
          initial={parseSettings((await cookies()).get(SETTINGS_COOKIE)?.value)}
        />
      ) : (
        <div className="mt-8">
          <Link href="/login" className="btn">
            Sign in to start
          </Link>
          {total > 0 && (
            <p className="mt-6 text-sm muted">{total.toLocaleString("en")} questions.</p>
          )}
        </div>
      )}

      {past.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-2 font-medium">Your exams</h2>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {past.map((e) => (
              <li key={e.id} className="flex items-center gap-4 py-2">
                <Link href={`/exam/${e.id}`} className="flex flex-1 gap-4 py-1 hover:underline">
                  <span className="flex-1">{examTitle(e)}</span>
                  <span className="muted">{dateFormat.format(new Date(e.started_at))}</span>
                  <span className="w-24 text-right font-medium">
                    {e.submitted_at ? `${formatScore(e.score)} / ${e.marks}` : "Continue"}
                  </span>
                </Link>
                <div className="w-24 text-right">
                  {e.submitted_at && <RetakeButton id={e.id} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
