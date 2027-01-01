// Reads the question CSV. Runs in the browser, before anything is uploaded.

import { guessSubjects, SUBJECTS, type Subject } from "./subjects";

export interface ImportRow {
  subject: Subject;
  stem: string;
  options: string[];
  correct_index: number;
  exam_name: string;
  organisation: string;
  year: number | null;
  page: number | null;
  number: number | null;
  review_note: string;
  import_key: string;
}

/** A text with a comma has no quotes, so every value after it is in the wrong column. */
export const SHIFTED = "too many columns; text with a comma needs double quotes";

/** A row that cannot be used, and why. */
export interface Problem {
  row: number;
  question: string;
  reason: string;
  /** The line as it was read: "question = …; option a = …". */
  content: string;
}

export interface Parsed {
  rows: ImportRow[];
  problems: Problem[];
  error: string | null;
}

const OPTIONS = ["option a", "option b", "option c", "option d"];
const REQUIRED_COLUMNS = ["question", ...OPTIONS, "answer"];

/** Other names for a column. */
const ALIASES: Record<string, string> = {
  a: "option a",
  b: "option b",
  c: "option c",
  d: "option d",
  "correct answer": "answer",
  "correct option": "answer",
  company: "company name",
  organisation: "company name",
  organization: "company name",
  "position name/exam type": "position",
  "position name": "position",
  "exam name": "position",
  "review note": "note",
};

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
export function parseCsv(text: string, comma = ","): string[][] {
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
    else if (ch === comma) {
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

/** "b", "B", "(b)", "b.", "Option B", Bangla "খ", "b) RAM" or the right option's text → 1. */
function answerIndex(value: string, options: string[]): number | null {
  const v = value.trim();
  const [, letter, rest] = /^(?:option\s*)?\(?([a-dক-ঘ])\)?(?:[).:।]\s*(.*))?$/iu.exec(v) ?? [];
  if (letter) {
    const i = Math.max("abcd".indexOf(letter.toLowerCase()), "কখগঘ".indexOf(letter));
    if (!rest || rest === options[i]) return i;
  }
  const i = v ? options.indexOf(v) : -1;
  return i === -1 ? null : i;
}

/** "A1" or "German A1" → "German A1"; "1", "HSK1" or "HSK 1" → "HSK 1". */
function levelName(subject: "german" | "chinese", value: string): string | null {
  const found =
    subject === "german"
      ? /^(?:german\s*)?([abc][12])$/i.exec(value)
      : /^(?:hsk\s*)?(?:level\s*)?([1-6])$/i.exec(value);
  if (!found) return null;
  return subject === "german" ? `German ${found[1]!.toUpperCase()}` : `HSK ${found[1]}`;
}

/** "2024", "Exam 2024" or "২০২৪" → 2024. */
function yearOf(value: string): number | null {
  const digits = value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  return toInt(/(?<!\d)(?:19|20)\d\d(?!\d)/.exec(digits)?.[0] ?? "", 1950, 2100);
}

function toInt(value: string, min: number, max: number): number | null {
  const n = Number(value.trim() || NaN);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Finds the header, also when an AI wrote a sentence above it or used another separator. */
function readTable(text: string) {
  const clean = text
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/\n```$/, "");
  for (const comma of [",", ";", "\t"]) {
    const table = parseCsv(clean, comma);
    const at = table.slice(0, 20).findIndex((cells) => {
      const names = cells.map((c) => c.trim().toLowerCase());
      return (
        (names.includes("question") && names.length > 1) ||
        names.includes("hanzi") ||
        names.includes("cefr")
      );
    });
    if (at !== -1) return { header: table[at]!, body: table.slice(at + 1), firstRow: at + 2 };
  }
  return null;
}

/** Shows which value ended up in which column. */
const describe = (columns: string[], cells: string[]) =>
  cells
    .map((cell, i) => `${columns[i] ?? "extra column"} = ${cell.trim().slice(0, 200)}`)
    .join("; ")
    .slice(0, 1200);

const failed = (error: string): Parsed => ({ rows: [], problems: [], error });

export function parseQuestions(text: string): Parsed {
  const table = readTable(text);
  if (!table) return failed("This is not a question CSV: its first line must name the columns.");
  const { body, firstRow } = table;
  const names = table.header.map((h) => h.trim().toLowerCase());
  if (names.includes("hanzi") || names.includes("cefr")) return parseWords(names, body, firstRow);
  const columns = names.map((name) => {
    const plain = name.replace(/[_\s]+/g, " ");
    return ALIASES[plain] ?? plain;
  });
  const missing = REQUIRED_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length > 0) return failed(`This CSV is missing these columns: ${missing.join(", ")}`);

  const seen = new Map<string, number>();
  const problems: Problem[] = [];
  const found: (ImportRow & { guess: boolean })[] = [];
  body.forEach((cells, index) => {
    const get = (name: string) => (cells[columns.indexOf(name)] ?? "").trim().normalize("NFC");
    const stem = get("question");
    const options = OPTIONS.map(get);
    const correct = answerIndex(get("answer"), options);
    const examName = get("position").slice(0, 200);
    const organisation = get("company name").slice(0, 200);
    const level = get("level");

    const given = get("subject").toLowerCase();
    const named = (Object.keys(SUBJECTS) as Subject[]).find(
      (key) => key === given || SUBJECTS[key].toLowerCase() === given,
    );
    const language = named === "german" || named === "chinese" ? levelName(named, level) : "";

    const reasons: string[] = [];
    // Happens when a text with a comma has no quotes: everything after it is in the wrong place.
    if (cells.slice(columns.length).some((c) => c.trim() !== "")) reasons.push(SHIFTED);
    else {
      if (!stem) reasons.push("no question");
      if (options.some((o) => !o)) reasons.push("an option is empty");
      else if (new Set(options).size < 4) reasons.push("two options are the same");
      if (correct === null) reasons.push("the answer is not a, b, c or d");
      if (given && !named) reasons.push(`unknown subject "${given.slice(0, 40)}"`);
      if (language === null)
        reasons.push(`the level must be ${named === "german" ? "A1 to C2" : "HSK 1 to HSK 6"}`);
      if (stem.length > 4000 || options.some((o) => o.length > 1000)) reasons.push("too long");
      // An empty extra column alone does no harm, but it explains any other mistake.
      if (reasons.length > 0 && cells.length > columns.length) reasons.splice(0, 9, SHIFTED);
    }
    if (reasons.length > 0 || correct === null) {
      problems.push({
        row: firstRow + index,
        question: stem.slice(0, 80),
        reason: reasons.join("; "),
        content: describe(columns, cells),
      });
      return;
    }

    // Same exam + page + number = same question, even after its text is corrected.
    // Two sets on one page can repeat a number, so repeats get a counter.
    const place = get("page number") + get("question number");
    const base = [
      organisation,
      examName,
      get("year"),
      get("page number"),
      get("question number"),
      place ? "" : [stem, ...options].join("|"),
    ]
      .join("|")
      .toLowerCase();
    const repeat = (seen.get(base) ?? 0) + 1;
    seen.set(base, repeat);

    found.push({
      guess: named === undefined,
      subject: named ?? "gk",
      stem,
      options,
      correct_index: correct,
      // The import key keeps the file's own spelling, so old uploads still match.
      exam_name: language || (SAME_NAME.get(examName) ?? examName),
      organisation: language ? "" : (SAME_NAME.get(organisation) ?? organisation),
      year: language ? null : yearOf(get("year")),
      page: toInt(get("page number"), 0, 100000),
      number: toInt(get("question number"), 0, 100000),
      review_note: get("note").slice(0, 500),
      import_key: `${base}#${repeat}`,
    });
  });
  const guesses = guessSubjects(
    found.map((r) => ({ ...r, paper: `${r.organisation}|${r.exam_name}|${r.year}` })),
  );
  const rows = found.map(({ guess, ...row }, i) =>
    guess ? { ...row, subject: guesses[i]! } : row,
  );
  const empty = rows.length + problems.length === 0;
  return { rows, problems, error: empty ? "This CSV has no questions in it." : null };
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
function parseWords(columns: string[], body: string[][], firstRow: number): Parsed {
  const chinese = columns.includes("hanzi");
  const needed = chinese ? ["hanzi", "english", "hsk_level"] : ["word", "meaning", "cefr"];
  const missing = needed.filter((c) => !columns.includes(c));
  if (missing.length > 0) return failed(`This CSV is missing these columns: ${missing.join(", ")}`);
  const words = body
    .map((cells, index) => {
      const get = (name: string) => (cells[columns.indexOf(name)] ?? "").trim().normalize("NFC");
      const meaning = get(needed[1]!).slice(0, 300);
      return {
        row: firstRow + index,
        content: describe(columns, cells),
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

  const rows: ImportRow[] = [];
  const problems: Problem[] = [];
  words.forEach((w, index) => {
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
    const level = levelName(chinese ? "chinese" : "german", w.level);
    if (wrong.length < 3 || !level) {
      const reason = level ? "too few words in the list" : "unknown level";
      problems.push({ row: w.row, question: w.word, reason, content: w.content });
      return;
    }
    const correct = start % 4;
    rows.push({
      subject: chinese ? "chinese" : "german",
      stem: `What does “${w.word}”${w.sound ? ` (${w.sound})` : ""} mean?`,
      options: [...wrong.slice(0, correct), w.meaning, ...wrong.slice(correct)],
      correct_index: correct,
      exam_name: level,
      organisation: "",
      year: null,
      page: null,
      number: toInt(w.number, 0, 100000),
      review_note: "",
      import_key: `${chinese ? "chinese" : "german"}|${w.number || index}|${w.word}`.toLowerCase(),
    });
  });
  return { rows, problems, error: words.length === 0 ? "This CSV has no words in it." : null };
}
