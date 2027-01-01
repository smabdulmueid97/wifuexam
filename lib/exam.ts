import { SUBJECTS, type Subject } from "@/lib/subjects";

/** Marks taken off for each wrong answer. */
export const NEGATIVE_MARKS = [0, 0.25, 0.5, 0.75] as const;

/** "BPSC · Assistant Programmer · 2020", as older exams were picked, or the subject. */
export function examTitle(exam: {
  subject: SubjectChoice;
  organisation: string;
  exam_name: string;
  year: number | null;
}): string {
  return (
    [exam.organisation, exam.exam_name, exam.year].filter(Boolean).join(" · ") ||
    SUBJECT_CHOICES[exam.subject]
  );
}

/** 7.5 → "7.5", 7 → "7", -0.25 → "-0.25" */
export const formatScore = (score: number) => String(Number(score.toFixed(2)));

/** "all" leaves out the two languages. */
export const SUBJECT_CHOICES = { all: "All job subjects", ...SUBJECTS } as const;
export type SubjectChoice = keyof typeof SUBJECT_CHOICES;

/** Questions per subject that the user has not had yet. */
export type Unseen = Partial<Record<Subject, number>>;

export function unseenIn(unseen: Unseen, choice: SubjectChoice): number {
  if (choice !== "all") return unseen[choice] ?? 0;
  return (Object.keys(SUBJECTS) as Subject[])
    .filter((subject) => subject !== "chinese" && subject !== "german")
    .reduce((sum, subject) => sum + (unseen[subject] ?? 0), 0);
}

export const MARKS = [10, 50, 100];

export interface Exam {
  id: string;
  subject: SubjectChoice;
  marks: number;
  answers: Record<string, number>;
  correct: number;
  wrong: number;
  negative_mark: number;
  score: number;
  organisation: string;
  exam_name: string;
  year: number | null;
  started_at: string;
  submitted_at: string | null;
  questions: {
    id: string;
    stem: string;
    options: string[];
    source: string;
    also_in: string[];
    review_note: string;
    correct_index: number | null;
  }[];
}

export function hasBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

export function optionLetter(index: number, bangla: boolean): string {
  return (bangla ? "কখগঘ" : "ABCD")[index] ?? "";
}

/** 75 → "1:15" */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
