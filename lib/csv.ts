// Reads the question CSV. Runs in the browser, before anything is uploaded.

import { guessSubjects, SUBJECTS, type Subject } from "./subjects";

export interface ImportRow {
  subject: Subject;
  /** True when the CSV did not say; an already saved subject is then kept. */
  subject_guessed: boolean;
  stem: string;
  options: string[];
  correct_index: number | null;
  exam_name: string;
  organisation: string;
  year: number | null;
  page: number | null;
  number: number | null;
  status: "live" | "review";
  review_note: string;
  import_key: string;
}

export const REQUIRED_COLUMNS = [
  "question",
  "option a",
  "option b",
  "option c",
  "option d",
  "answer",
] as const;

/** Different spellings of the same company or position, and the one to use. */
const SAME_NAME = new Map([
  ["Janata Bank Ltd.", "Janata Bank Limited"],
  ["Sonali Bank Ltd.", "Sonali Bank Limited"],
  ["Sonali & Janata Bank Ltd.", "Sonali & Janata Bank"],
  ["Sonali and Janata Bank", "Sonali & Janata Bank"],
  ["Assistant programmer", "Assistant Programmer"],
  ["Assistant Programmer (AP)", "Assistant Programmer"],
  ["Assistant Network Engineer (ANE)", "Assistant Network Engineer"],
  ["Sub-Assistant Director (Tech.)", "Sub-Assistant Director (Technical)"],
]);

/** RFC 4180 parser: quoted fields, escaped quotes, line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (input[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** "a"-"d", "A"-"D" or Bangla "ক"-"ঘ" → 0-3. */
function answerIndex(value: string): number | null {
  const v = value.trim().toLowerCase();
  if (v.length !== 1) return null;
  const i = Math.max("abcd".indexOf(v), "কখগঘ".indexOf(v));
  return i === -1 ? null : i;
}

function toInt(value: string, min: number, max: number): number | null {
  const n = Number(value.trim() || NaN);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function parseQuestions(text: string): { rows: ImportRow[]; error: string | null } {
  const [header, ...body] = parseCsv(text);
  const columns = (header ?? []).map((h) => h.trim().toLowerCase());
  if (columns.includes("hanzi") || columns.includes("cefr")) return parseWords(columns, body);
  const missing = REQUIRED_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    return { rows: [], error: `This CSV is missing these columns: ${missing.join(", ")}` };
  }

  const seen = new Map<string, number>();
  const rows: ImportRow[] = [];
  for (const cells of body) {
    const get = (name: string) => (cells[columns.indexOf(name)] ?? "").trim().normalize("NFC");
    const stem = get("question").slice(0, 4000);
    if (!stem) continue;
    const options = ["a", "b", "c", "d"].map((l) => get(`option ${l}`));
    const correct = answerIndex(get("answer"));
    const examName = get("position name/exam type").slice(0, 200);
    const organisation = get("company name").slice(0, 200);

    const given = get("subject").toLowerCase();
    const subject = (Object.keys(SUBJECTS) as Subject[]).find(
      (key) => key === given || SUBJECTS[key].toLowerCase() === given,
    );

    const problems: string[] = [];
    if (options.some((o) => !o)) problems.push("missing option");
    if (correct === null) problems.push("missing answer");
    // A note alone does not hold a question back; it is shown under the question.
    const incomplete = problems.length > 0;
    const note = get("review note");
    if (note) problems.push(note);

    // Same exam + page + number = same question, even after its text is corrected.
    // Two sets on one page can repeat a number, so repeats get a counter.
    const place = get("page number") + get("question number");
    const base = [
      organisation,
      examName,
      get("year"),
      get("page number"),
      get("question number"),
      place ? "" : stem,
    ]
      .join("|")
      .toLowerCase();
    const repeat = (seen.get(base) ?? 0) + 1;
    seen.set(base, repeat);

    rows.push({
      subject: subject ?? "gk",
      subject_guessed: subject === undefined,
      stem,
      options,
      correct_index: correct,
      // The import key above keeps the file's own spelling, so old uploads still match.
      exam_name: SAME_NAME.get(examName) ?? examName,
      organisation: SAME_NAME.get(organisation) ?? organisation,
      year: toInt(get("year"), 1950, 2100),
      page: toInt(get("page number"), 0, 100000),
      number: toInt(get("question number"), 0, 100000),
      status: incomplete ? "review" : "live",
      review_note: problems.join("; ").slice(0, 500),
      import_key: `${base}#${repeat}`,
    });
  }
  const guesses = guessSubjects(
    rows.map((r) => ({ ...r, paper: `${r.organisation}|${r.exam_name}|${r.year}` })),
  );
  rows.forEach((row, i) => {
    if (row.subject_guessed) row.subject = guesses[i]!;
  });
  return { rows, error: rows.length === 0 ? "This CSV has no questions in it." : null };
}

/** The separate meanings in "to have; to own (to possess)", for comparing two words. */
const meanings = (text: string) =>
  text
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, "")
    .split(/[;,/]/)
    .map((part) => part.trim().replace(/^(to|a|an|the) /, ""))
    .filter(Boolean);

/** The same text always gives the same number, so a second upload makes the same questions. */
function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Turns a German (word, meaning, cefr) or Chinese (hanzi, english, hsk_level) list into questions. */
function parseWords(
  columns: string[],
  body: string[][],
): { rows: ImportRow[]; error: string | null } {
  const chinese = columns.includes("hanzi");
  const needed = chinese ? ["hanzi", "english", "hsk_level"] : ["word", "meaning", "cefr"];
  const missing = needed.filter((c) => !columns.includes(c));
  if (missing.length > 0) {
    return { rows: [], error: `This CSV is missing these columns: ${missing.join(", ")}` };
  }
  const words = body
    .map((cells) => {
      const get = (name: string) => (cells[columns.indexOf(name)] ?? "").trim().normalize("NFC");
      const meaning = get(needed[1]!).slice(0, 300);
      return {
        word: get(needed[0]!),
        meaning,
        parts: meanings(meaning),
        level: get(needed[2]!),
        kind: get("part_of_speech"),
        sound: get("pinyin"),
        number: get(chinese ? "number" : "rank"),
      };
    })
    .filter((w) => w.word && w.meaning);

  const rows = words.map((w, index): ImportRow => {
    // Wrong options: nearby words of the same kind and level, never one that is also right.
    const wrong: string[] = [];
    const used = new Set(w.parts);
    for (const other of words) if (other.word === w.word) other.parts.forEach((p) => used.add(p));
    const start = hash(w.word + w.number);
    for (const sameKind of [true, false]) {
      for (let i = 0; i < words.length && wrong.length < 3; i++) {
        const other = words[(start + i * 7919) % words.length]!;
        if (sameKind && (other.kind !== w.kind || other.level !== w.level)) continue;
        if (other.word === w.word || other.parts.some((p) => used.has(p))) continue;
        if (other.meaning === w.meaning || wrong.includes(other.meaning)) continue;
        wrong.push(other.meaning);
        other.parts.forEach((p) => used.add(p));
      }
    }
    const correct = start % 4;
    const options = [...wrong.slice(0, correct), w.meaning, ...wrong.slice(correct)];
    const complete = options.length === 4;
    return {
      subject: chinese ? "chinese" : "german",
      subject_guessed: false,
      stem: `What does “${w.word}”${w.sound ? ` (${w.sound})` : ""} mean?`,
      options: [...options, "", "", ""].slice(0, 4),
      correct_index: complete ? correct : null,
      exam_name: chinese ? `HSK ${w.level}` : `German ${w.level}`,
      organisation: "",
      year: null,
      page: null,
      number: toInt(w.number, 0, 100000),
      status: complete ? "live" : "review",
      review_note: complete ? "" : "too few words in the list",
      import_key: `${chinese ? "chinese" : "german"}|${w.number || index}|${w.word}`.toLowerCase(),
    };
  });
  return { rows, error: rows.length === 0 ? "This CSV has no words in it." : null };
}
