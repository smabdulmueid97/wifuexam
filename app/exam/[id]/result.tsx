"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RetakeButton } from "@/components/retake-button";
import { ReviewedQuestion } from "@/components/reviewed-question";
import { examTitle, formatScore, type Exam } from "@/lib/exam";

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
      <p className="muted">{examTitle(exam)}</p>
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
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/" className="btn">
          New exam
        </Link>
        <RetakeButton id={exam.id} />
      </div>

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
          return (
            <ReviewedQuestion
              key={q.id}
              id={q.id}
              number={i + 1}
              stem={q.stem}
              options={q.options}
              correct={q.correct_index}
              mine={mine}
              source={q.source}
              alsoIn={q.also_in}
              reviewNote={q.review_note}
              explanation={q.explanation}
              note={mine === undefined ? "Skipped" : undefined}
            />
          );
        })}
      </ol>
    </>
  );
}
