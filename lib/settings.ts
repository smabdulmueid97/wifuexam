import { MARKS, NEGATIVE_MARKS, POOLS, REPEATS, type PaperChoice, type Pool } from "@/lib/exam";

/** Exam settings, kept in a cookie on the user's device. */
export const SETTINGS_COOKIE = "exam_settings";

export interface ExamSettings {
  paper: PaperChoice;
  pool: Pool;
  marks: number;
  negative: number;
  repeat: number;
}

export const ANY_PAPER: PaperChoice = { organisation: "", exam_name: "", year: "" };

/** Reads the cookie's decoded value. Anything missing or invalid becomes the default. */
export function parseSettings(json: string | undefined): ExamSettings {
  let raw: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(json ?? "{}");
    if (value && typeof value === "object") raw = value as Record<string, unknown>;
  } catch {
    // Use the defaults.
  }
  const text = (key: string) => (typeof raw[key] === "string" ? raw[key] : "");
  const oneOf = (options: readonly number[], key: string, fallback: number) =>
    options.includes(raw[key] as number) ? (raw[key] as number) : fallback;
  const pool = text("pool");
  return {
    paper: {
      organisation: text("organisation"),
      exam_name: text("exam_name"),
      year: text("year"),
    },
    pool: Object.hasOwn(POOLS, pool) ? (pool as Pool) : "mix",
    marks: oneOf(MARKS, "marks", 20),
    negative: oneOf(NEGATIVE_MARKS, "negative", 0),
    repeat: oneOf(REPEATS, "repeat", 2),
  };
}

export function serializeSettings({ paper, ...rest }: ExamSettings): string {
  return JSON.stringify({ ...paper, ...rest });
}
