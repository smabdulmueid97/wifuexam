import { useCallback, useEffect, useRef, useState } from "react";
import { data, Link, useFetcher } from "react-router";
import { assertSameOrigin, getSupabase, requireUser, throwDbError } from "~/lib/auth.server";
import { clock, EXAM_TYPES, hasBangla, optionLetter, type Exam } from "~/lib/exam";
import type { Route } from "./+types/exam";

export async function loader({ request, params, context }: Route.LoaderArgs) {
  requireUser(context, request);
  const { data: exam, error } = await getSupabase(context).rpc("get_exam", { p_id: params.id });
  throwDbError(error);
  return { exam: exam as Exam };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  assertSameOrigin(request);
  requireUser(context, request);
  const { error } = await getSupabase(context).rpc("submit_exam", {
    p_id: params.id,
    p_answers: await request.json(),
  });
  if (error) {
    console.error("submit_exam failed", error.code, error.message);
    return data({ failed: true }, { status: 500 });
  }
  return { failed: false };
}

export default function ExamPage({ loaderData }: Route.ComponentProps) {
  const { exam } = loaderData;
  return exam.submitted_at ? <Result exam={exam} /> : <TakeExam key={exam.id} exam={exam} />;
}

function TakeExam({ exam }: { exam: Exam }) {
  const fetcher = useFetcher<typeof action>();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [left, setLeft] = useState<number | null>(null);
  const autoSubmitted = useRef(false);
  const storageKey = `exam:${exam.id}`;
  const total = exam.questions.length;
  const answered = Object.keys(answers).length;
  const failed = fetcher.data?.failed === true;
  const sending = fetcher.state !== "idle";

  // Answers are kept on this device, so a refresh or lost connection loses nothing.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore once after hydration
      if (saved) setAnswers(JSON.parse(saved) as Record<string, number>);
    } catch {
      // Storage is off: the exam still works, it just cannot be resumed.
    }
  }, [storageKey]);

  function choose(id: string, option: number) {
    const next = { ...answers, [id]: option };
    setAnswers(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // See above.
    }
  }

  const submit = useCallback(() => {
    void fetcher.submit(answers, { method: "post", encType: "application/json" });
  }, [answers, fetcher]);

  // One minute per mark; hands in the paper at zero.
  useEffect(() => {
    const end = new Date(exam.started_at).getTime() + exam.marks * 60_000;
    const tick = () => {
      const seconds = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0 && !autoSubmitted.current) {
        autoSubmitted.current = true;
        submit();
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [exam.started_at, exam.marks, submit]);

  return (
    <>
      <h1 className="sr-only">{EXAM_TYPES[exam.exam_type]} exam</h1>
      <div className="sticky top-0 z-10 -mx-5 flex justify-between border-b border-neutral-200 bg-white px-5 py-3 text-sm">
        <span>
          {answered} of {total} answered
        </span>
        <span
          role="timer"
          className={`font-medium tabular-nums ${left !== null && left < 60 ? "text-red-700" : ""}`}
        >
          {left === null ? "" : clock(left)}
        </span>
      </div>

      <ol className="mt-8 space-y-10">
        {exam.questions.map((q, i) => {
          const bangla = hasBangla(q.stem);
          return (
            <li key={q.id}>
              <fieldset disabled={sending || left === 0}>
                <legend className="mb-3 font-medium whitespace-pre-line">
                  {i + 1}. {q.stem}
                </legend>
                <div className="space-y-2">
                  {q.options.map((option, o) => (
                    <label
                      key={o}
                      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 px-4 py-2 hover:border-neutral-900 has-checked:border-neutral-900 has-checked:bg-neutral-100 has-focus-visible:outline-2"
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === o}
                        onChange={() => choose(q.id, o)}
                        className="size-4 shrink-0 accent-neutral-900"
                      />
                      <span className="muted">{optionLetter(o, bangla)}</span>
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>

      <div className="mt-12">
        {failed && !sending && (
          <p role="alert" className="mb-4 text-red-700">
            Your answers could not be sent. They are saved on this device. Please try again.
          </p>
        )}
        {answered < total && (
          <p className="mb-4 muted">{total - answered} questions are not answered yet.</p>
        )}
        <button type="button" className="btn w-full sm:w-auto" onClick={submit} disabled={sending}>
          {sending ? "Submitting…" : "Submit exam"}
        </button>
      </div>
    </>
  );
}

function Result({ exam }: { exam: Exam }) {
  const [onlyMistakes, setOnlyMistakes] = useState(false);
  useEffect(() => {
    try {
      localStorage.removeItem(`exam:${exam.id}`);
    } catch {
      // Nothing to clean up.
    }
    window.scrollTo(0, 0);
  }, [exam.id]);

  return (
    <>
      <p className="muted">{EXAM_TYPES[exam.exam_type]}</p>
      <h1 className="mt-1 text-5xl font-semibold tracking-tight">
        {exam.correct} <span className="text-2xl font-normal muted">/ {exam.marks}</span>
      </h1>
      <p className="mt-3">
        {exam.correct} correct, {exam.wrong} wrong, {exam.marks - exam.correct - exam.wrong} skipped
      </p>
      <Link to="/" className="mt-6 btn">
        New exam
      </Link>

      <label className="mt-12 flex items-center gap-2 border-t border-neutral-200 pt-6 text-sm">
        <input
          type="checkbox"
          checked={onlyMistakes}
          onChange={(e) => setOnlyMistakes(e.target.checked)}
          className="size-4 accent-neutral-900"
        />
        Show only the ones I missed
      </label>
      <ol className="mt-6 space-y-10">
        {exam.questions.map((q, i) => {
          const mine = exam.answers[q.id];
          if (onlyMistakes && mine === q.correct_index) return null;
          const bangla = hasBangla(q.stem);
          return (
            <li key={q.id}>
              <p className="font-medium whitespace-pre-line">
                {i + 1}. {q.stem}
              </p>
              <ul className="mt-3 space-y-1">
                {q.options.map((option, o) => {
                  const right = o === q.correct_index;
                  const wrong = o === mine && !right;
                  return (
                    <li
                      key={o}
                      className={`flex gap-3 rounded-lg px-4 py-2 ${
                        right ? "bg-green-50 text-green-900" : wrong ? "bg-red-50 text-red-900" : ""
                      }`}
                    >
                      <span className="opacity-60">{optionLetter(o, bangla)}</span>
                      <span className="flex-1">{option}</span>
                      {(right || wrong) && (
                        <span className="shrink-0 text-sm">
                          {wrong ? "Your answer" : mine === o ? "Correct" : "Right answer"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 px-4 text-xs muted">
                {mine === undefined && "Skipped. "}
                {q.source}
              </p>
            </li>
          );
        })}
      </ol>
    </>
  );
}
