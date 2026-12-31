// Reads the question CSV. Runs in the browser, before anything is uploaded.

export type ExamType = "bcs" | "other";

export interface ImportRow {
  exam_type: ExamType;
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

    const problems: string[] = [];
    if (options.some((o) => !o)) problems.push("missing option");
    if (correct === null) problems.push("missing answer");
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
      exam_type: /\bBCS\b/i.test(`${organisation} ${examName}`) ? "bcs" : "other",
      stem,
      options,
      correct_index: correct,
      // The import key above keeps the file's own spelling, so old uploads still match.
      exam_name: SAME_NAME.get(examName) ?? examName,
      organisation: SAME_NAME.get(organisation) ?? organisation,
      year: toInt(get("year"), 1950, 2100),
      page: toInt(get("page number"), 0, 100000),
      number: toInt(get("question number"), 0, 100000),
      status: problems.length > 0 ? "review" : "live",
      review_note: problems.join("; ").slice(0, 500),
      import_key: `${base}#${repeat}`,
    });
  }
  return { rows, error: rows.length === 0 ? "This CSV has no questions in it." : null };
}
