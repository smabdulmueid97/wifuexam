"use client";

import { useActionState, useState } from "react";
import { startExam } from "@/app/actions";
import { EXAM_TYPES, MARKS, NEGATIVE_MARKS, type ExamChoice } from "@/lib/exam";

function Choices<T extends string | number>(props: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label?: (value: T) => string;
  disabled?: (value: T) => boolean;
  columns: string;
}) {
  return (
    <fieldset>
      <legend className="mb-3 font-medium">{props.legend}</legend>
      <div className={`grid gap-2 ${props.columns}`}>
        {props.options.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 px-3 py-2 text-center hover:border-neutral-900 has-checked:border-neutral-900 has-checked:bg-neutral-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:pointer-events-none has-disabled:opacity-30"
          >
            <input
              type="radio"
              name={props.name}
              value={option}
              checked={props.value === option}
              disabled={props.disabled?.(option)}
              onChange={() => props.onChange(option)}
              className="sr-only"
            />
            {props.label?.(option) ?? option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function StartForm({ counts }: { counts: Record<ExamChoice, number> }) {
  const [state, action, busy] = useActionState(startExam, { error: null });
  const [type, setType] = useState<ExamChoice>("all");
  const [marks, setMarks] = useState(20);
  const [negative, setNegative] = useState<number>(0);
  const tooMany = marks > counts[type];

  return (
    <form action={action} className="mt-10 space-y-8">
      <Choices
        legend="Exam"
        name="type"
        options={Object.keys(EXAM_TYPES) as ExamChoice[]}
        value={type}
        onChange={setType}
        label={(key) => EXAM_TYPES[key]}
        columns="sm:grid-cols-3"
      />
      <Choices
        legend="Marks"
        name="marks"
        options={MARKS}
        value={marks}
        onChange={setMarks}
        disabled={(m) => m > counts[type]}
        columns="grid-cols-5"
      />
      <Choices
        legend="Negative marking per wrong answer"
        name="negative"
        options={NEGATIVE_MARKS}
        value={negative}
        onChange={setNegative}
        label={(n) => (n === 0 ? "0" : n.toFixed(2))}
        columns="grid-cols-4"
      />
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <div>
        <button className="btn w-full sm:w-auto" disabled={busy || tooMany}>
          Start exam
        </button>
        <p className="mt-3 text-sm muted">
          {tooMany
            ? "There are not enough questions for that many marks yet."
            : `${marks} questions, ${marks} minutes. ${
                negative === 0
                  ? "No negative marking."
                  : `Each wrong answer takes off ${negative.toFixed(2)}.`
              }`}
        </p>
      </div>
    </form>
  );
}
