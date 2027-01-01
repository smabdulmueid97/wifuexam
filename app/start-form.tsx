"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { startExam } from "@/app/actions";
import { Choices } from "@/components/choices";
import { useSettings } from "@/components/use-settings";
import { EXAM_TYPES, matches, POOLS, type ExamChoice, type Paper, type Pool } from "@/lib/exam";
import { ANY_PAPER, type ExamSettings } from "@/lib/settings";

const TYPES = Object.keys(EXAM_TYPES) as ExamChoice[];

/** `onlyPool` is set by links such as "Practise my wrong questions" and ignores the saved paper. */
export function StartForm(props: {
  papers: Paper[];
  initial: ExamSettings;
  onlyPool: Pool | null;
}) {
  const [state, action, busy] = useActionState(startExam, { error: null });
  const [settings] = useSettings(props.initial, props.papers);
  const [wantedType, setType] = useState<ExamChoice>("all");

  const pool = props.onlyPool ?? settings.pool;
  const paper = props.onlyPool ? ANY_PAPER : settings.paper;
  const count = (type: ExamChoice) =>
    props.papers
      .filter((p) => (type === "all" || p.exam_type === type) && matches(p, paper))
      .reduce((sum, p) => sum + p[pool], 0);
  const type = count(wantedType) > 0 ? wantedType : "all";
  const available = count(type);
  const marks = Math.min(settings.marks, available);
  const { negative } = settings;

  return (
    <form action={action} className="mt-8 space-y-8">
      <Choices
        legend="Which exam?"
        name="type"
        options={TYPES}
        value={type}
        onChange={setType}
        label={(key) => `${EXAM_TYPES[key]} (${count(key).toLocaleString("en")})`}
        disabled={(key) => count(key) === 0}
        columns="sm:grid-cols-3"
      />
      <input type="hidden" name="marks" value={marks} />
      <input type="hidden" name="negative" value={negative} />
      <input type="hidden" name="pool" value={pool} />
      <input type="hidden" name="repeat" value={settings.repeat} />
      <input type="hidden" name="organisation" value={paper.organisation} />
      <input type="hidden" name="exam_name" value={paper.exam_name} />
      <input type="hidden" name="year" value={paper.year} />
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <div>
        <button className="btn w-full" disabled={busy || available === 0}>
          Start exam
        </button>
        <p className="mt-3 text-sm muted">
          {available === 0
            ? "No questions match your settings."
            : [
                `${marks} questions, ${marks} minutes`,
                negative === 0
                  ? "no negative marking"
                  : `${negative.toFixed(2)} off per wrong answer`,
                pool !== "mix" && POOLS[pool].toLowerCase(),
                paper.organisation,
                paper.exam_name,
                paper.year,
              ]
                .filter(Boolean)
                .join(" · ")}{" "}
          <Link href="/settings" className="link">
            Change
          </Link>
        </p>
      </div>
    </form>
  );
}
