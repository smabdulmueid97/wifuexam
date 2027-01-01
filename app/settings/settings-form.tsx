"use client";

import { Choices } from "@/components/choices";
import { PaperSelects } from "@/components/paper-selects";
import { useSettings } from "@/components/use-settings";
import { MARKS, matches, NEGATIVE_MARKS, POOLS, REPEATS, type Paper, type Pool } from "@/lib/exam";
import type { ExamSettings } from "@/lib/settings";

export function SettingsForm({ papers, initial }: { papers: Paper[]; initial: ExamSettings }) {
  const [settings, update] = useSettings(initial, papers);
  const { paper, pool, marks, negative, repeat } = settings;
  const count = (key: Pool) =>
    papers.filter((p) => matches(p, paper)).reduce((sum, p) => sum + p[key], 0);
  return (
    <>
      <PaperSelects papers={papers} value={paper} onChange={(paper) => update({ paper })} />
      <Choices
        legend="Questions"
        name="pool"
        options={Object.keys(POOLS) as Pool[]}
        value={pool}
        onChange={(pool) => update({ pool })}
        label={(key) => `${POOLS[key]} (${count(key).toLocaleString("en")})`}
        disabled={(key) => count(key) === 0}
        columns="sm:grid-cols-3"
      />
      <Choices
        legend="Marks"
        name="marks"
        options={MARKS}
        value={marks}
        onChange={(marks) => update({ marks })}
        columns="grid-cols-5"
      />
      <Choices
        legend="Negative marking per wrong answer"
        name="negative"
        options={NEGATIVE_MARKS as readonly number[]}
        value={negative}
        onChange={(negative) => update({ negative })}
        label={(n) => (n === 0 ? "0" : n.toFixed(2))}
        columns="grid-cols-4"
      />
      <div>
        <Choices
          legend="Repeat wrong questions"
          name="repeat"
          options={REPEATS as readonly number[]}
          value={repeat}
          onChange={(repeat) => update({ repeat })}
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
    </>
  );
}
