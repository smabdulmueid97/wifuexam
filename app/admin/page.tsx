import Link from "next/link";
import { SUBJECTS } from "@/lib/subjects";
import { requireAdmin, throwDbError } from "@/lib/supabase";
import { QuestionList } from "./question-list";
import { UploadForm } from "./upload-form";

const PAGE_SIZE = 50;

async function load(search: Record<string, string | string[] | undefined>) {
  const supabase = await requireAdmin();
  const params = new Map(
    Object.entries(search).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
  const status = params.get("status") === "review" ? "review" : "live";
  const subject = params.get("subject") ?? "";
  const q = (params.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.trunc(Number(params.get("page")) || 1));

  let query = supabase
    .from("wifu_questions")
    .select("id, stem, organisation, exam_name, year, review_note", { count: "exact" })
    .eq("status", status);
  if (Object.hasOwn(SUBJECTS, subject)) query = query.eq("subject", subject);
  if (q) query = query.ilike("stem", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  const countOf = (s: string) =>
    supabase.from("wifu_questions").select("id", { count: "exact", head: true }).eq("status", s);

  const [list, live, review] = await Promise.all([
    query
      .order("organisation")
      .order("page")
      .order("number")
      .order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    countOf("live"),
    countOf("review"),
  ]);
  // PGRST103: a page number past the end of the list.
  if (list.error?.code !== "PGRST103") throwDbError(list.error);
  return {
    questions: (list.data ?? []) as {
      id: string;
      stem: string;
      organisation: string;
      exam_name: string;
      year: number | null;
      review_note: string;
    }[],
    pages: Math.max(1, Math.ceil((list.count ?? 0) / PAGE_SIZE)),
    live: live.count ?? 0,
    review: review.count ?? 0,
    filters: { status, subject, q, page },
  };
}

export default async function Questions({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { questions, pages, live, review, filters } = await load(await searchParams);
  const href = (page: number) =>
    `?${new URLSearchParams({ status: filters.status, subject: filters.subject, q: filters.q, page: String(page) })}`;
  return (
    <>
      <h1 className="sr-only">Admin</h1>
      <UploadForm />
      <h2 className="mt-12 mb-4 text-xl font-semibold">Questions</h2>
      <form className="grid gap-2 sm:grid-cols-[12rem_10rem_1fr_auto]" key={href(0)}>
        <select name="status" aria-label="Status" defaultValue={filters.status} className="input">
          <option value="live">In exams ({live})</option>
          <option value="review">Needs fixing ({review})</option>
        </select>
        <select
          name="subject"
          aria-label="Subject"
          defaultValue={filters.subject}
          className="input"
        >
          <option value="">All subjects</option>
          {Object.entries(SUBJECTS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <input
          name="q"
          type="search"
          aria-label="Search question text"
          placeholder="Search"
          defaultValue={filters.q}
          className="input"
        />
        <button className="btn-light">Show</button>
      </form>

      {questions.length === 0 ? (
        <p className="py-16 text-center muted">
          {live + review === 0 ? "No questions yet. Upload a CSV above." : "Nothing matches."}
        </p>
      ) : (
        <QuestionList
          key={href(filters.page)}
          questions={questions.map((q) => ({
            id: q.id,
            stem: q.stem,
            source: [q.organisation, q.exam_name, q.year].filter(Boolean).join(" · "),
            review_note: q.review_note,
          }))}
        />
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {filters.page > 1 ? (
            <Link href={href(filters.page - 1)} className="link">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="muted">
            Page {filters.page} of {pages}
          </span>
          {filters.page < pages ? (
            <Link href={href(filters.page + 1)} className="link">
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
