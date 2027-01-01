import Link from "next/link";
import { ReviewedQuestion } from "@/components/reviewed-question";
import { isLanguage, partLabel, partsIn, type Unseen } from "@/lib/exam";
import { SUBJECTS, type Subject } from "@/lib/subjects";
import { requireUser, throwDbError } from "@/lib/supabase";

const TABS = { wrong: "Wrong", correct: "Correct", skipped: "Skipped" } as const;
type Tab = keyof typeof TABS;
const PAGE_SIZE = 20;

interface Revision {
  /** Questions the user has done, per subject and level or year; "" is the whole subject. */
  done: Unseen;
  counts: Record<Tab, number>;
  questions: {
    id: string;
    stem: string;
    options: string[];
    correct_index: number;
    source: string;
    also_in: string[];
    review_note: string;
    explanation: string | null;
    answer: number | null;
    times_correct: number;
    times_wrong: number;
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
  const page = Math.min(10_000, Math.max(1, Math.trunc(Number(get("page")) || 1)));

  const supabase = await requireUser("/revision");
  const subject = Object.hasOwn(SUBJECTS, get("subject")) ? (get("subject") as Subject) : "";
  const part = subject ? get("part") : "";
  const revision = await supabase.rpc("wifu_revision", {
    p_result: tab,
    p_page: page,
    p_subject: subject,
    p_part: part,
  });
  throwDbError(revision.error);
  const { done, counts, questions } = revision.data as Revision;
  const subjects = (Object.keys(SUBJECTS) as Subject[]).filter((key) => done[key]);
  const total = subjects.reduce((sum, key) => sum + (done[key]?.[""] ?? 0), 0);
  const pages = Math.max(1, Math.ceil(counts[tab] / PAGE_SIZE));
  const href = (show: Tab, p: number, inSubject: string = subject, inPart = part) =>
    `/revision?${new URLSearchParams({
      show,
      ...(inSubject && { subject: inSubject }),
      ...(inPart && { part: inPart }),
      ...(p > 1 && { page: String(p) }),
    })}`;

  return (
    <>
      <h1 className="text-2xl font-semibold">Revision</h1>

      {subjects.length > 0 && (
        <Filter
          label="Exam"
          items={["", ...subjects].map((key) => ({
            key,
            name: key === "" ? "All" : SUBJECTS[key as Subject],
            count: key === "" ? total : (done[key as Subject]?.[""] ?? 0),
            href: href(tab, 1, key, ""),
            active: key === subject,
          }))}
        />
      )}
      {subject && done[subject] && (
        <Filter
          label={isLanguage(subject) ? "Level" : "Year"}
          items={["", ...partsIn(done, subject)].map((key) => ({
            key,
            name: key === "" ? (isLanguage(subject) ? "All levels" : "All years") : partLabel(key),
            count: done[subject]?.[key] ?? 0,
            href: href(tab, 1, subject, key),
            active: key === part,
          }))}
        />
      )}

      <nav aria-label="Revision" className="mt-8 mb-6 flex gap-6 border-b border-neutral-200">
        {(Object.keys(TABS) as Tab[]).map((key) => (
          <Link
            key={key}
            href={href(key, 1)}
            prefetch={false}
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

      {questions.length === 0 ? (
        <p className="py-16 text-center muted">Nothing here yet.</p>
      ) : (
        <ol className="space-y-10">
          {questions.map((q, i) => (
            <ReviewedQuestion
              key={q.id}
              id={q.id}
              number={(page - 1) * PAGE_SIZE + i + 1}
              stem={q.stem}
              options={q.options}
              correct={q.correct_index}
              mine={q.answer}
              source={q.source}
              alsoIn={q.also_in}
              reviewNote={q.review_note}
              explanation={q.explanation}
              note={[
                q.times_wrong > 0 && `Wrong ${times(q.times_wrong)}`,
                q.times_correct > 0 && `Right ${times(q.times_correct)}`,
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
            <Link href={href(tab, page - 1)} prefetch={false} className="link">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={href(tab, page + 1)} prefetch={false} className="link">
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

function Filter(props: {
  label: string;
  items: { key: string; name: string; count: number; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={props.label} className="mt-8">
      <h2 className="mb-3 font-medium">{props.label}</h2>
      <div className="flex flex-wrap gap-2">
        {props.items.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            prefetch={false}
            scroll={false}
            aria-current={item.active ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-lg border px-4 py-2 ${
              item.active
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-300 hover:border-neutral-900"
            }`}
          >
            {item.name} ({item.count.toLocaleString("en")})
          </Link>
        ))}
      </div>
    </nav>
  );
}
