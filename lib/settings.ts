import { isLanguage, MARKS, NEGATIVE_MARKS, SUBJECT_CHOICES, type SubjectChoice } from "@/lib/exam";

/** Exam settings, kept in a cookie on the user's device. */
export const SETTINGS_COOKIE = "exam_settings";

export interface ExamSettings {
  subject: SubjectChoice;
  /** A level ("HSK 1", "German A1") or a year ("2021", "none"). "" is all of them. */
  part: string;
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
  const saved = typeof raw.subject === "string" ? raw.subject : "";
  const subject = Object.hasOwn(SUBJECT_CHOICES, saved) ? (saved as SubjectChoice) : "all";
  const part = typeof raw.part === "string" ? raw.part : "";
  const valid = isLanguage(subject)
    ? (subject === "german" ? /^German [ABC][12]$/ : /^HSK [1-6]$/).test(part)
    : /^(\d{4}|none)$/.test(part);
  return {
    subject,
    part: valid ? part : "",
    marks: oneOf(MARKS, "marks", 10),
    negative: oneOf(NEGATIVE_MARKS, "negative", 0),
  };
}
