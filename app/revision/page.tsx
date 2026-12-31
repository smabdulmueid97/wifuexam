import Link from "next/link";
import { ReviewedQuestion } from "@/components/reviewed-question";
import type { Paper } from "@/lib/exam";
import { requireUser, throwDbError } from "@/lib/supabase";
import { FilterForm } from "./filter-form";

const TABS = { wrong: "Wrong", correct: "Correct", skipped: "Skipped" } as const;
type Tab = keyof typeof TABS;
const PAGE_SIZE = 20;

interface Revision {
  counts: Record<Tab, number>;
  questions: {
    id: string;
    stem: string;
    options: string[];
    correct_index: number;
    source: string;
    also_in: string[];
    answer: number | null;
    times_correct: number;
    times_wrong: number;
    repeats_left: number;
  }[];
}

const times = (n: number) => (n === 1 ? "once" : `${n} times`);

export default async function RevisionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const get = (key: string) => (typeof search[key] === "string" ? search[key] : "");
  const tab: Tab = get("show") in TABS ? (get("show") as Tab) : "wrong";
  const paper = {
    organisation: get("organisation"),
    exam_name: get("exam_name"),
    year: /^\d{4}$/.test(get("year")) ? get("year") : "",
  };
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(get("page")) || 1)));

  const supabase = await requireUser("/revision");
  const [papers, revision] = await Promise.all([
    supabase.rpc("wifu_filters"),
    supabase.rpc("wifu_revision", {
      p_result: tab,
      p_organisation: paper.organisation,
      p_exam_name: paper.exam_name,
      p_year: Number(paper.year) || null,
      p_page: page,
    }),
  ]);
  throwDbError(papers.error);
  throwDbError(revision.error);
  const { counts, questions } = revision.data as Revision;
  const pages = Math.max(1, Math.ceil(counts[tab] / PAGE_SIZE));
  const href = (show: Tab, p: number) =>
    `/revision?${new URLSearchParams({ ...paper, show, page: String(p) })}`;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Revision</h1>
      <p className="mt-2 muted">Every question from your exams, by your latest answer.</p>

      <nav aria-label="Revision" className="mt-8 mb-6 flex gap-6 border-b border-neutral-200">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link
            key={key}
            href={href(key, 1)}
            aria-current={key === tab ? "page" : undefined}
            className={`-mb-px border-b-2 pb-3 ${
              key === tab
                ? "border-neutral-900 font-medium"
                : "border-transparent muted hover:text-neutral-900"
            }`}
          >
            {TABS[key]} ({counts[key].toLocaleString("en")})
          </Link>
        ))}
      </nav>

      <FilterForm
        papers={(papers.data as Paper[]).filter((p) => p.mix > p.new)}
        value={paper}
        result={tab}
      />

      {tab === "wrong" && counts.wrong > 0 && (
        <Link href="/?pool=wrong" className="mt-6 btn">
          Practise my wrong questions
        </Link>
      )}

      {questions.length === 0 ? (
        <p className="py-16 text-center muted">Nothing here yet.</p>
      ) : (
        <ol className="mt-10 space-y-10">
          {questions.map((q, i) => (
            <ReviewedQuestion
              key={q.id}
              number={(page - 1) * PAGE_SIZE + i + 1}
              stem={q.stem}
              options={q.options}
              correct={q.correct_index}
              mine={q.answer}
              source={q.source}
              alsoIn={q.also_in}
              note={[
                q.times_wrong > 0 && `Wrong ${times(q.times_wrong)}`,
                q.times_correct > 0 && `Right ${times(q.times_correct)}`,
                q.repeats_left > 0 &&
                  `Comes back until you answer it right ${times(q.repeats_left)}${q.times_correct > 0 && tab === "correct" ? " more" : ""}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </ol>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-10 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={href(tab, page - 1)} className="link">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={href(tab, page + 1)} className="link">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
