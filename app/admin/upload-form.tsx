"use client";

import { useState } from "react";
import {
  clearUpload,
  explainProblems,
  finishUpload,
  uploadRows,
  type Added,
} from "@/app/admin/actions";
import { CSV_HEADER } from "@/lib/csv-prompt";
import { parseQuestions, SHIFTED, type Problem } from "@/lib/csv";
import { partLabel } from "@/lib/exam";
import { SUBJECTS } from "@/lib/subjects";
import { CopyButton } from "./copy-button";

const BATCH = 250;

interface Result {
  file: string;
  added: Added[];
  duplicates: number;
  problems: Problem[];
  error: string | null;
  /** The file itself is wrong, so an AI has to make it again. */
  rejected: boolean;
  /** The exact mistakes, written by Gemini. */
  exact: string | null;
}

/** UTF-8, or the UTF-16 that Excel writes. Anything else would ruin the Bangla text. */
function decode(bytes: ArrayBuffer): string | null {
  const [first, second] = new Uint8Array(bytes);
  const utf16 = first === 0xff && second === 0xfe;
  try {
    return new TextDecoder(utf16 ? "utf-16le" : "utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** What to tell the AI so that it corrects what was rejected. */
function fixRequest({ problems, error, exact }: Result): string {
  const details = new Map(
    [...(exact ?? "").matchAll(/^Line (\d+):\s*(.+)$/gm)].map((m) => [Number(m[1]), m[2]]),
  );
  // The checked reason always comes first; Gemini only adds detail.
  const lines = problems.map((p) =>
    [
      `Line ${p.row}, question "${p.question || "(empty)"}"`,
      `Reason: ${p.reason}.`,
      p.reason === SHIFTED
        ? `It was read as: ${p.content}`
        : details.has(p.row) && `Detail: ${details.get(p.row)}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return [
    `Your CSV was rejected. Correct the mistakes below and give me the complete CSV again, with all questions, not only the corrected ones. Follow the same rules and use exactly this header:\n${CSV_HEADER}`,
    ...(problems.length > 0 ? lines : [`Reason: ${error}`, exact]),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function UploadForm() {
  const [progress, setProgress] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);

  /** Saves the whole file, or nothing if anything is wrong with it. */
  async function save(file: File): Promise<Result> {
    const result: Result = {
      file: file.name,
      added: [],
      duplicates: 0,
      problems: [],
      error: null,
      rejected: false,
      exact: null,
    };
    const stopped = "The upload stopped. Nothing was saved. Please upload the file again.";
    try {
      const text = decode(await file.arrayBuffer());
      if (text === null)
        return {
          ...result,
          error: "This file is not UTF-8. It has to be a CSV in UTF-8.",
          rejected: true,
        };
      const { rows, problems, error } = parseQuestions(text);
      if (error || problems.length > 0) {
        setProgress("Finding the exact reason…");
        const whole = error ? { error, start: text.slice(0, 1500) } : null;
        // Without an answer, the reasons found here are shown.
        const exact = await explainProblems(problems.slice(0, 40), whole).catch(() => null);
        return { ...result, problems, error, exact, rejected: true };
      }

      const upload = crypto.randomUUID();
      if (!(await clearUpload()).ok) return { ...result, error: stopped };
      for (let i = 0; i < rows.length; i += BATCH) {
        setProgress(`Saving ${file.name}: ${i.toLocaleString("en")} of ${rows.length}…`);
        const duplicates = await uploadRows(upload, rows.slice(i, i + BATCH));
        if (duplicates === null) {
          await clearUpload();
          return { ...result, duplicates: 0, error: stopped };
        }
        result.duplicates += duplicates;
      }
      const added = await finishUpload(upload, rows.length - result.duplicates);
      if (added) return { ...result, added };
      await clearUpload();
    } catch {
      // Offline, for example. The next upload clears what is left.
    }
    return { ...result, duplicates: 0, error: stopped };
  }

  async function upload(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = ""; // Lets the same file be chosen again.
    setResults([]);
    for (const file of files) {
      setProgress(`Reading ${file.name}…`);
      const result = await save(file);
      setResults((before) => [...before, result]);
    }
    setProgress(null);
  }

  return (
    <>
      <label className="flex min-h-36 cursor-pointer items-center justify-center rounded-lg border border-dashed border-neutral-400 px-4 text-center hover:border-neutral-900 has-focus-visible:outline-2 has-disabled:cursor-default has-disabled:opacity-60">
        <input
          type="file"
          accept=".csv,text/csv"
          multiple
          disabled={progress !== null}
          onChange={(e) => void upload(e.currentTarget)}
          className="sr-only"
        />
        <span role="status">{progress ?? "Choose CSV files"}</span>
      </label>
      {results.map((result, i) => (
        <ResultCard key={i} result={result} />
      ))}
    </>
  );
}

export function ResultCard({ result }: { result: Result }) {
  const { added, duplicates, problems, error, rejected } = result;
  const total = added.reduce((sum, group) => sum + group.n, 0);
  return (
    <section className="mt-6 rounded-lg border border-neutral-200 p-4">
      <h3 className="text-sm break-all muted">{result.file}</h3>
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {error}
        </p>
      )}
      {problems.length > 0 && (
        <p role="alert" className="mt-2 font-medium text-red-700">
          Rejected, nothing was saved. {problems.length.toLocaleString("en")}{" "}
          {problems.length === 1 ? "line has" : "lines have"} a mistake.
        </p>
      )}
      {!error && !rejected && (
        <p className="mt-2 font-medium">
          {total.toLocaleString("en")} added
          {duplicates > 0 && `, ${duplicates.toLocaleString("en")} already here`}
        </p>
      )}
      {added.length > 0 && (
        <ul className="mt-2 text-sm muted">
          {added.map((group) => (
            <li key={`${group.subject} ${group.part}`}>
              {SUBJECTS[group.subject]}, {partLabel(group.part)}: {group.n.toLocaleString("en")}
            </li>
          ))}
        </ul>
      )}
      {rejected && (
        <div className="mt-4">
          <p className="mb-3 text-sm">
            Paste this message to your AI, then upload the CSV that it gives you.
          </p>
          <CopyButton text={fixRequest(result)} label="Copy message for the AI" />
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-neutral-100 p-3 font-sans text-sm whitespace-pre-wrap">
            {fixRequest(result)}
          </pre>
        </div>
      )}
    </section>
  );
}
