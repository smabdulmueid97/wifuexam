import { MARKS, NEGATIVE_MARKS, SUBJECT_CHOICES, type SubjectChoice } from "@/lib/exam";

/** Exam settings, kept in a cookie on the user's device. */
export const SETTINGS_COOKIE = "exam_settings";

export interface ExamSettings {
  subject: SubjectChoice;
  marks: number;
  negative: number;
}

/** Reads the cookie's decoded value. Anything missing or invalid becomes the default. */
export function parseSettings(json: string | undefined): ExamSettings {
  let raw: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(json ?? "{}");
    if (value && typeof value === "object") raw = value as Record<string, unknown>;
  } catch {
    // Use the defaults.
  }
  const oneOf = (options: readonly number[], key: string, fallback: number) =>
    options.includes(raw[key] as number) ? (raw[key] as number) : fallback;
  const subject = typeof raw.subject === "string" ? raw.subject : "";
  return {
    subject: Object.hasOwn(SUBJECT_CHOICES, subject) ? (subject as SubjectChoice) : "all",
    marks: oneOf(MARKS, "marks", 10),
    negative: oneOf(NEGATIVE_MARKS, "negative", 0),
  };
}
