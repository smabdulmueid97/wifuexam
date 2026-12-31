"use client";

import { matches, type Paper, type PaperChoice } from "@/lib/exam";

const FIELDS = [
  { key: "organisation", label: "Company", any: "All companies" },
  { key: "exam_name", label: "Position", any: "All positions" },
  { key: "year", label: "Year", any: "All years" },
] as const;

/** Company, position and year. Each list only offers what fits the other two. */
export function PaperSelects(props: {
  papers: Paper[];
  value: PaperChoice;
  onChange: (value: PaperChoice) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem]">
      {FIELDS.map(({ key, label, any }) => {
        const options = new Set(
          props.papers
            .filter((p) => p[key] && matches(p, { ...props.value, [key]: "" }))
            .map((p) => String(p[key])),
        );
        const sorted = [...options].sort((a, b) =>
          key === "year" ? Number(b) - Number(a) : a.localeCompare(b),
        );
        return (
          <label key={key} className="block min-w-0">
            <span className="mb-2 block font-medium">{label}</span>
            <select
              name={key}
              value={props.value[key]}
              onChange={(e) => props.onChange({ ...props.value, [key]: e.target.value })}
              className="input"
            >
              <option value="">{any}</option>
              {sorted.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        );
      })}
    </div>
  );
}
