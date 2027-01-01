"use client";

import { useActionState, useState } from "react";
import { startExam } from "@/app/actions";
import { PaperSelects } from "@/components/paper-selects";
import {
  EXAM_TYPES,
  MARKS,
  matches,
  NEGATIVE_MARKS,
  POOLS,
  REPEATS,
  type ExamChoice,
  type Paper,
  type Pool,
} from "@/lib/exam";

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

export function StartForm({ papers, initialPool }: { papers: Paper[]; initialPool: Pool }) {
  const [state, action, busy] = useActionState(startExam, { error: null });
  const [type, setType] = useState<ExamChoice>("all");
  const [paper, setPaper] = useState({ organisation: "", exam_name: "", year: "" });
  const [pool, setPool] = useState<Pool>(initialPool);
  const [wantedMarks, setMarks] = useState(20);
  const [negative, setNegative] = useState<number>(0);
  const [repeat, setRepeat] = useState<number>(2);

  const ofType = papers.filter((p) => type === "all" || p.exam_type === type);
  const matching = ofType.filter((p) => matches(p, paper));
  const count = (key: Pool) => matching.reduce((sum, p) => sum + p[key], 0);
  const available = count(pool);
  // A small set gets one extra choice: all of it.
  const choices = MARKS.filter((m) => m <= available);
  if (available > 0 && available < 100 && !choices.includes(available)) choices.push(available);
  const marks = Math.min(wantedMarks, available);
  const shownMarks = choices.includes(marks) ? marks : (choices.at(-1) ?? 0);

  return (
    <form action={action} className="mt-10 space-y-8">
      <fieldset>
        <legend className="sr-only">Exam</legend>
        <div className="grid grid-cols-3 border-b border-neutral-200">
          {(Object.keys(EXAM_TYPES) as ExamChoice[]).map((key) => (
            <label
              key={key}
              className="-mb-px flex cursor-pointer flex-col items-center justify-end border-b-2 border-transparent px-2 py-3 text-center text-neutral-500 hover:text-neutral-900 has-checked:border-neutral-900 has-checked:font-medium has-checked:text-neutral-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
            >
              <input
                type="radio"
                name="type"
                value={key}
                checked={type === key}
                onChange={() => {
                  setType(key);
                  setPaper({ organisation: "", exam_name: "", year: "" });
                }}
                className="sr-only"
              />
              {EXAM_TYPES[key]}
              <span className="text-sm font-normal muted">
                {papers
                  .filter((p) => key === "all" || p.exam_type === key)
                  .reduce((sum, p) => sum + p.mix, 0)
                  .toLocaleString("en")}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <PaperSelects papers={ofType} value={paper} onChange={setPaper} />
      <Choices
        legend="Questions"
        name="pool"
        options={Object.keys(POOLS) as Pool[]}
        value={pool}
        onChange={setPool}
        label={(key) => `${POOLS[key]} (${count(key).toLocaleString("en")})`}
        disabled={(key) => count(key) === 0}
        columns="sm:grid-cols-3"
      />
      {choices.length > 0 && (
        <Choices
          legend="Marks"
          name="marks"
          options={choices}
          value={shownMarks}
          onChange={setMarks}
          columns="grid-cols-5"
        />
      )}
      <Choices
        legend="Negative marking per wrong answer"
        name="negative"
        options={NEGATIVE_MARKS}
        value={negative}
        onChange={setNegative}
        label={(n) => (n === 0 ? "0" : n.toFixed(2))}
        columns="grid-cols-4"
      />
      <div>
        <Choices
          legend="Repeat wrong questions"
          name="repeat"
          options={REPEATS}
          value={repeat}
          onChange={setRepeat}
          label={(n) => (n === 0 ? "Never" : `${n}×`)}
          columns="grid-cols-5"
        />
        <p className="mt-3 text-sm muted">
          {repeat === 0
            ? "Questions you get wrong will not be brought back on purpose."
            : `A question you get wrong comes back in later exams until you answer it right ${
                repeat === 1 ? "once" : `${repeat} times`
              }.`}
        </p>
      </div>
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <div>
        <button className="btn w-full sm:w-auto" disabled={busy || available === 0}>
          Start exam
        </button>
        <p className="mt-3 text-sm muted">
          {available === 0
            ? "No questions match these choices."
            : `${shownMarks} questions, ${shownMarks} minutes. ${
                negative === 0
                  ? "No negative marking."
                  : `Each wrong answer takes off ${negative.toFixed(2)}.`
              }`}
        </p>
      </div>
    </form>
  );
}
