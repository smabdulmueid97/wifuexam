/** Marks taken off for each wrong answer. */
export const NEGATIVE_MARKS = [0, 0.25, 0.5, 0.75] as const;

export const POOLS = { mix: "Mixed", new: "Only new", wrong: "Only my wrong ones" } as const;
export type Pool = keyof typeof POOLS;

/** How many right answers it takes before a missed question stops coming back. */
export const REPEATS = [0, 1, 2, 3, 5] as const;

/** One company / position / year, with how many questions the user has there in each pool. */
export interface Paper extends Record<Pool, number> {
  exam_type: "bcs" | "other";
  organisation: string;
  exam_name: string;
  year: number | null;
}

export interface PaperChoice {
  organisation: string;
  exam_name: string;
  year: string;
}

/** Empty values mean "any". */
export function matches(paper: Paper, choice: PaperChoice): boolean {
  return (
    (!choice.organisation || paper.organisation === choice.organisation) &&
    (!choice.exam_name || paper.exam_name === choice.exam_name) &&
    (!choice.year || String(paper.year) === choice.year)
  );
}

/** "BPSC · Assistant Programmer · 2020", or the kind of exam when nothing was picked. */
export function examTitle(exam: {
  exam_type: ExamChoice;
  organisation: string;
  exam_name: string;
  year: number | null;
}): string {
  return (
    [exam.organisation, exam.exam_name, exam.year].filter(Boolean).join(" · ") ||
    EXAM_TYPES[exam.exam_type]
  );
}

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
  pool: Pool;
  organisation: string;
  exam_name: string;
  year: number | null;
  repeat_wrong: number;
  started_at: string;
  submitted_at: string | null;
  questions: {
    id: string;
    stem: string;
    options: string[];
    source: string;
    also_in: string[];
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
