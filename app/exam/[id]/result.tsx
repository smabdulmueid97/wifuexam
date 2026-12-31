"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EXAM_TYPES, formatScore, hasBangla, optionLetter, type Exam } from "@/lib/exam";

export function Result({ exam }: { exam: Exam }) {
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
        {formatScore(exam.score)} <span className="text-2xl font-normal muted">/ {exam.marks}</span>
      </h1>
      <p className="mt-3">
        {exam.correct} correct, {exam.wrong} wrong, {exam.marks - exam.correct - exam.wrong} skipped
      </p>
      {exam.negative_mark > 0 && (
        <p className="mt-1 muted">
          {exam.correct} − {exam.wrong} × {exam.negative_mark.toFixed(2)} ={" "}
          {formatScore(exam.score)}
        </p>
      )}
      <Link href="/" className="mt-6 btn">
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
