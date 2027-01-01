"use client";

import { Choices } from "@/components/choices";
import { useSettings } from "@/components/use-settings";
import {
  isLanguage,
  MARKS,
  NEGATIVE_MARKS,
  partLabel,
  partsIn,
  SUBJECT_CHOICES,
  unseenIn,
  type SubjectChoice,
  type Unseen,
} from "@/lib/exam";
import type { ExamSettings } from "@/lib/settings";

export function SettingsForm({ unseen, initial }: { unseen: Unseen; initial: ExamSettings }) {
  const [{ subject, part, marks, negative }, update] = useSettings(initial);
  const count = (n: number) => n.toLocaleString("en");
  return (
    <>
      <div>
        <Choices
          legend="Exam"
          name="subject"
          options={Object.keys(SUBJECT_CHOICES) as SubjectChoice[]}
          value={subject}
          onChange={(subject) => update({ subject, part: "" })}
          label={(key) => `${SUBJECT_CHOICES[key]} (${count(unseenIn(unseen, key))})`}
          disabled={(key) => unseenIn(unseen, key) === 0}
          columns="grid-cols-2 sm:grid-cols-3"
        />
        <p className="mt-3 text-sm muted">
          Questions left. A question never comes twice, unless you retake an exam.
        </p>
      </div>
      <Choices
        legend={isLanguage(subject) ? "Level" : "Year"}
        name="part"
        options={["", ...partsIn(unseen, subject)]}
        value={part}
        onChange={(part) => update({ part })}
        label={(key) =>
          key === ""
            ? isLanguage(subject)
              ? "All levels"
              : "All years"
            : `${partLabel(key)} (${count(unseenIn(unseen, subject, key))})`
        }
        disabled={(key) => unseenIn(unseen, subject, key) === 0}
        columns="grid-cols-2 sm:grid-cols-4"
      />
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
