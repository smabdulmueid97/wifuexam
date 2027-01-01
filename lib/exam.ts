import { SUBJECTS, type Subject } from "@/lib/subjects";

/** Marks taken off for each wrong answer. */
export const NEGATIVE_MARKS = [0, 0.25, 0.5, 0.75] as const;

/** "German A1", "Math · 2021", or for older exams "BPSC · Assistant Programmer · 2020". */
export function examTitle(exam: {
  subject: SubjectChoice;
  organisation: string;
  exam_name: string;
  year: number | null;
}): string {
  const paper = [exam.organisation, exam.exam_name].filter(Boolean);
  return [...(paper.length ? paper : [SUBJECT_CHOICES[exam.subject]]), exam.year]
    .filter(Boolean)
    .join(" · ");
}

/** 7.5 → "7.5", 7 → "7", -0.25 → "-0.25" */
export const formatScore = (score: number) => String(Number(score.toFixed(2)));

/** "all" leaves out the two languages. */
export const SUBJECT_CHOICES = { all: "All job subjects", ...SUBJECTS } as const;
export type SubjectChoice = keyof typeof SUBJECT_CHOICES;

export const isLanguage = (subject: SubjectChoice) => subject === "chinese" || subject === "german";

/**
 * Questions that the user has not had yet, per subject and part. A part is a level ("HSK 1",
 * "German A1") or a year ("2021", "none"); "" is the whole subject.
 */
export type Unseen = Partial<Record<Subject, Record<string, number>>>;

const subjectsIn = (choice: SubjectChoice) =>
  choice === "all"
    ? (Object.keys(SUBJECTS) as Subject[]).filter((subject) => !isLanguage(subject))
    : [choice];

export function unseenIn(unseen: Unseen, choice: SubjectChoice, part = ""): number {
  return subjectsIn(choice).reduce((sum, subject) => sum + (unseen[subject]?.[part] ?? 0), 0);
}

/** Levels from easy to hard, or years from new to old with "none" last. */
export function partsIn(unseen: Unseen, choice: SubjectChoice): string[] {
  const parts = new Set(
    subjectsIn(choice).flatMap((subject) => Object.keys(unseen[subject] ?? {})),
  );
  parts.delete("");
  const sorted = [...parts].sort();
  if (isLanguage(choice)) return sorted;
  return [...sorted.filter((p) => p !== "none").reverse(), ...sorted.filter((p) => p === "none")];
}

export const partLabel = (part: string) =>
  part === "none" ? "No year" : part.replace("German ", "");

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
    /** Null until somebody asked for one, and during the exam. */
    explanation: string | null;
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
