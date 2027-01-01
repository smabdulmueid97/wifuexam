"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useEffectEvent, useState, useTransition } from "react";
import { submitExam } from "@/app/actions";
import { SpeakButton } from "@/components/speak-button";
import { clock, examTitle, hasBangla, optionLetter, type Exam } from "@/lib/exam";

export function TakeExam({ exam }: { exam: Exam }) {
  const router = useRouter();
  const [sending, startSending] = useTransition();
  const [failed, setFailed] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timeUp, setTimeUp] = useState(false);
  const storageKey = `exam:${exam.id}`;
  const total = exam.questions.length;
  const answered = Object.keys(answers).length;

  // Answers are kept on this device, so a refresh or lost connection loses nothing.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setAnswers(JSON.parse(saved) as Record<string, number>);
    } catch {
      // Storage is off: the exam still works, it just cannot be resumed.
    }
  }, [storageKey]);

  const choose = useCallback(
    (id: string, option: number) =>
      setAnswers((old) => {
        const next = { ...old, [id]: option };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // See above.
        }
        return next;
      }),
    [storageKey],
  );

  function submit() {
    startSending(async () => {
      try {
        const { ok } = await submitExam(exam.id, answers);
        setFailed(!ok);
        if (ok) router.refresh();
      } catch {
        setFailed(true); // Offline, for example.
      }
    });
  }

  return (
    <>
      <h1 className="text-xl font-semibold">{examTitle(exam)}</h1>
      <p className="mt-1 mb-4 text-sm muted">
        {exam.negative_mark > 0
          ? `Each wrong answer takes off ${exam.negative_mark.toFixed(2)}. Skipped questions cost nothing.`
          : "No negative marking."}
      </p>
      <div className="sticky top-0 z-10 -mx-5 flex justify-between border-b border-neutral-200 bg-white px-5 py-3 text-sm">
        <span>
          {answered} of {total} answered
        </span>
        {/* One minute per mark; hands in the paper at zero. */}
        <Timer
          end={new Date(exam.started_at).getTime() + exam.marks * 60_000}
          onEnd={() => {
            setTimeUp(true);
            submit();
          }}
        />
      </div>

      <ol className="mt-8 space-y-10">
        {exam.questions.map((q, i) => (
          <Question
            key={q.id}
            q={q}
            number={i + 1}
            answer={answers[q.id]}
            disabled={sending || timeUp}
            onChoose={choose}
          />
        ))}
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

/** On its own, so that a tick does not draw all the questions again. */
function Timer({ end, onEnd }: { end: number; onEnd: () => void }) {
  const [left, setLeft] = useState<number | null>(null);
  const finish = useEffectEvent(onEnd);
  useEffect(() => {
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) {
        clearInterval(timer);
        finish();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [end]);
  return (
    <span
      role="timer"
      className={`font-medium tabular-nums ${left !== null && left < 60 ? "text-red-700" : ""}`}
    >
      {left === null ? "" : clock(left)}
    </span>
  );
}

/** Drawn again only when its own answer changes, not for every answer in the exam. */
const Question = memo(function Question({
  q,
  number,
  answer,
  disabled,
  onChoose,
}: {
  q: Exam["questions"][number];
  number: number;
  answer: number | undefined;
  disabled: boolean;
  onChoose: (id: string, option: number) => void;
}) {
  const bangla = hasBangla(q.stem);
  return (
    <li>
      <fieldset disabled={disabled}>
        <legend className="mb-3 w-full font-medium whitespace-pre-line">
          <span className="flex items-start gap-3">
            <span className="flex-1">
              {number}. {q.stem}
            </span>
            <SpeakButton
              text={q.stem}
              german={q.source.startsWith("German ")}
              label="Read the question aloud"
            />
          </span>
          <span className="mt-1 block text-xs font-normal muted">{q.source}</span>
          {q.review_note && (
            <span className="mt-1 block text-xs font-normal text-red-700">
              Note: {q.review_note}
            </span>
          )}
        </legend>
        <div className="space-y-2">
          {q.options.map((option, o) => (
            <div key={o} className="flex items-center gap-1">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 rounded-lg border border-neutral-200 px-4 py-2 hover:border-neutral-900 has-checked:border-neutral-900 has-checked:bg-neutral-100 has-focus-visible:outline-2">
                <input
                  type="radio"
                  name={q.id}
                  checked={answer === o}
                  onChange={() => onChoose(q.id, o)}
                  className="size-4 shrink-0 accent-neutral-900"
                />
                <span className="muted">{optionLetter(o, bangla)}</span>
                <span>{option}</span>
              </label>
              <SpeakButton text={option} label={`Read option ${optionLetter(o, bangla)} aloud`} />
            </div>
          ))}
        </div>
      </fieldset>
    </li>
  );
});
