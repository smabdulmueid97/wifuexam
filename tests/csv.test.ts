import { describe, expect, it } from "vitest";
import { parseCsv, parseQuestions } from "../lib/csv";

const HEADER =
  "page number,question number,question,option a,option b,option c,option d,answer,position name/exam type,company name,year";

describe("question CSV", () => {
  it("reads quotes, commas and line breaks inside fields", () => {
    expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n1,2')).toEqual([
      ["a", 'b, "c"\nd'],
      ["1", "2"],
    ]);
  });

  it("sorts rows into BCS and other, and holds back incomplete ones", () => {
    const { rows, error } = parseQuestions(
      [
        HEADER,
        "1,1,কোনটি শুদ্ধ?,ক,খ,গ,ঘ,B,Preliminary Exam,47th BCS (General),2025",
        "1,2,Q2,a,b,c,d,ঘ,Assistant Programmer,BPSC,2022",
        "1,3,Q3,a,,c,d,,Officer,Sonali Bank,",
      ].join("\n"),
    );
    expect(error).toBeNull();
    expect(rows.map((r) => [r.exam_type, r.correct_index, r.status])).toEqual([
      ["bcs", 1, "live"],
      ["other", 3, "live"],
      ["other", null, "review"],
    ]);
    expect(rows[2]!.review_note).toBe("missing option; missing answer");
    expect(rows[2]!.year).toBeNull();
  });

  it("holds back rows with a review note", () => {
    const { rows } = parseQuestions(`${HEADER},review note\n1,1,Q,a,b,c,d,a,X,Y,2020,check text`);
    expect(rows[0]).toMatchObject({ status: "review", review_note: "check text" });
  });

  it("keeps the same key when text is corrected, and separates repeated numbers", () => {
    const line = (q: string) => `37,3,${q},a,b,c,d,a,AE,RPGCL,2022`;
    const first = parseQuestions([HEADER, line("bad txt"), line("set 2")].join("\n")).rows;
    const second = parseQuestions([HEADER, line("good text"), line("set 2")].join("\n")).rows;
    expect(first.map((r) => r.import_key)).toEqual(second.map((r) => r.import_key));
    expect(first[0]!.import_key).not.toBe(first[1]!.import_key);
  });

  it("explains missing columns", () => {
    expect(parseQuestions("question,answer\nQ,a").error).toMatch(/option a, option b/);
  });
});

describe("names", () => {
  it("use one spelling, without changing which question a row belongs to", () => {
    const { rows } = parseQuestions(
      "question,option a,option b,option c,option d,answer,position name/exam type,company name\n" +
        "Q,1,2,3,4,a,Assistant programmer,Sonali Bank Ltd.",
    );
    expect(rows[0]).toMatchObject({
      exam_name: "Assistant Programmer",
      organisation: "Sonali Bank Limited",
    });
    expect(rows[0]!.import_key).toContain("sonali bank ltd.|assistant programmer");
  });
});
