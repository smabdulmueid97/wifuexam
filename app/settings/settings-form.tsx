"use client";

import { Choices } from "@/components/choices";
import { useSettings } from "@/components/use-settings";
import {
  MARKS,
  NEGATIVE_MARKS,
  SUBJECT_CHOICES,
  unseenIn,
  type SubjectChoice,
  type Unseen,
} from "@/lib/exam";
import type { ExamSettings } from "@/lib/settings";

export function SettingsForm({ unseen, initial }: { unseen: Unseen; initial: ExamSettings }) {
  const [{ subject, marks, negative }, update] = useSettings(initial);
  return (
    <>
      <div>
        <Choices
          legend="Exam"
          name="subject"
          options={Object.keys(SUBJECT_CHOICES) as SubjectChoice[]}
          value={subject}
          onChange={(subject) => update({ subject })}
          label={(key) => `${SUBJECT_CHOICES[key]} (${unseenIn(unseen, key).toLocaleString("en")})`}
          disabled={(key) => unseenIn(unseen, key) === 0}
          columns="grid-cols-2 sm:grid-cols-3"
        />
        <p className="mt-3 text-sm muted">
          Questions left. A question never comes twice, unless you retake an exam.
        </p>
      </div>
      <Choices
        legend="Marks"
        name="marks"
        options={MARKS}
        value={marks}
        onChange={(marks) => update({ marks })}
        columns="grid-cols-3"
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
    </>
  );
}
