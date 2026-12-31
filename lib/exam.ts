/** Marks taken off for each wrong answer. */
export const NEGATIVE_MARKS = [0, 0.25, 0.5, 0.75] as const;

/** 7.5 → "7.5", 7 → "7", -0.25 → "-0.25" */
export const formatScore = (score: number) => String(Number(score.toFixed(2)));

export const EXAM_TYPES = { bcs: "BCS", other: "Other government jobs", all: "Both" } as const;
export type ExamChoice = keyof typeof EXAM_TYPES;

export const MARKS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

export interface Exam {
  id: string;
  exam_type: ExamChoice;
  marks: number;
  answers: Record<string, number>;
  correct: number;
  wrong: number;
  negative_mark: number;
  score: number;
  started_at: string;
  submitted_at: string | null;
  questions: {
    id: string;
    stem: string;
    options: string[];
    source: string;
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
