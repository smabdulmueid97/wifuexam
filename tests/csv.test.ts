import { describe, expect, it } from "vitest";
import { parseCsv, parseQuestions } from "../lib/csv";
import { CSV_EXAMPLE, CSV_HEADER } from "../lib/csv-prompt";

const HEADER =
  "page number,question number,question,option a,option b,option c,option d,answer,position name/exam type,company name,year";

describe("question CSV", () => {
  it("reads quotes, commas and line breaks inside fields", () => {
    expect(parseCsv('\uFEFFa,"b, ""c""\nd"\r\n1,2')).toEqual([
      ["a", 'b, "c"\nd'],
      ["1", "2"],
    ]);
  });

  it("leaves out rows with a mistake and says why", () => {
    const { rows, problems, error } = parseQuestions(
      [
        HEADER,
        "1,1,কোনটি শুদ্ধ?,ক,খ,গ,ঘ,B,Preliminary Exam,47th BCS (General),2025",
        "1,2,Q2,a,b,c,d,ঘ,Assistant Programmer,BPSC,২০২২",
        "1,3,Q3,a,,c,d,,Officer,Sonali Bank,",
        "1,4,Well, a comma,a,b,c,d,a,Officer,Sonali Bank,2020",
        "1,5,Q5,a,a,c,d,a,Officer,Sonali Bank,2020",
      ].join("\n"),
    );
    expect(error).toBeNull();
    expect(rows.map((r) => [r.correct_index, r.year])).toEqual([
      [1, 2025],
      [3, 2022],
    ]);
    expect(problems.map((p) => [p.row, p.reason])).toEqual([
      [4, "an option is empty; the answer is not a, b, c or d"],
      [5, "too many columns; text with a comma needs double quotes"],
      [6, "two options are the same"],
    ]);
  });

  it("reads the example of the AI prompt completely", () => {
    const { rows, problems, error } = parseQuestions(CSV_EXAMPLE);
    expect([error, problems]).toEqual([null, []]);
    expect(rows.map((r) => [r.subject, r.exam_name, r.year, r.correct_index])).toEqual([
      ["it", "Assistant Programmer", 2024, 1],
      ["bangla", "47th BCS Preliminary", 2025, 2],
      ["math", "Officer", null, 2],
      ["german", "German A1", null, 1],
      ["chinese", "HSK 1", null, 3],
    ]);
    expect(CSV_EXAMPLE.split("\n").every((l) => parseCsv(l)[0]!.length === 12)).toBe(true);
  });

  it("forgives small mistakes of an AI", () => {
    const line = (answer: string) => `it;;;;;Q ${answer};ROM;RAM;SSD;HDD;${answer};`;
    const answers = ["(b)", "B.", "Option b", "b) RAM", "RAM", "খ"];
    const { rows, problems } = parseQuestions(
      `Here is your file:\n\n\`\`\`csv\n${[CSV_HEADER.replaceAll(",", ";"), ...answers.map(line)].join("\n")}\n\`\`\``,
    );
    expect(problems).toEqual([]);
    expect(rows.map((r) => r.correct_index)).toEqual(answers.map(() => 1));
  });

  it("needs a real level for a language and a real subject", () => {
    const { problems } = parseQuestions(
      `${CSV_HEADER}\ngerman,D1,,,,Q,1,2,3,4,a,\nchinese,,,,,Q,1,2,3,4,a,\ncooking,,,,,Q,1,2,3,4,a,`,
    );
    expect(problems.map((p) => p.reason)).toEqual([
      "the level must be A1 to C2",
      "the level must be HSK 1 to HSK 6",
      'unknown subject "cooking"',
    ]);
  });

  it("blames the missing quotes when a comma moved every value", () => {
    const { problems } = parseQuestions(
      `${CSV_HEADER}\nmath,,BPSC,Officer,2024,Find x, y and z,1,2,3,4,a,`,
    );
    expect(problems.map((p) => p.reason)).toEqual([
      "too many columns; text with a comma needs double quotes",
    ]);
    expect(problems[0]!.content).toContain("question = Find x; option a = y and z");
  });

  it("keeps the note", () => {
    const { rows } = parseQuestions(`${HEADER},review note\n1,1,Q,a,b,c,d,a,X,Y,2020,check text`);
    expect(rows[0]!.review_note).toBe("check text");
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

describe("subjects", () => {
  const subjects = (csv: string) => parseQuestions(csv).rows.map((r) => r.subject);

  it("come from the subject column, or else from the question", () => {
    expect(
      subjects(
        [
          "subject,question,option a,option b,option c,option d,answer",
          "Math,Which keyword is used in SQL?,1,2,3,4,a",
          ",Which SQL command removes a table?,DROP,DELETE,CUT,END,a",
          ",What is the synonym of 'Incite'?,Urge,Permit,Calm,Stop,a",
          ",He was accused ___ stealing.,of,by,for,with,a",
          ",শুদ্ধ বানান কোনটি?,ক,খ,গ,ঘ,a",
          ",বাংলাদেশের দীর্ঘতম নদী কোনটি?,ক,খ,গ,ঘ,a",
        ].join("\n"),
      ),
    ).toEqual(["math", "it", "english", "english", "bangla", "gk"]);
  });

  it("of unclear questions follow the questions around them", () => {
    const line = (q: string) => `${q},p1,p2,p3,p4,a`;
    const [, middle] = subjects(
      [
        "question,option a,option b,option c,option d,answer",
        line("What does SQL do?"),
        line("Qwerty zxcv?"),
        line("What is a CPU?"),
      ].join("\n"),
    );
    expect(middle).toEqual("it");
  });
});

describe("word lists", () => {
  const german = [
    "rank,word,part_of_speech,meaning,cefr",
    "1,Haus,noun,house,A1",
    '2,Heim,noun,"home, house",A1',
    "3,Hund,noun,dog,A1",
    "4,Katze,noun,cat,A1",
    "5,Baum,noun,tree,A1",
    "6,gehen,verb,to go,A1",
  ].join("\n");

  it("become questions with one right answer, the same on every upload", () => {
    const { rows, error } = parseQuestions(german);
    expect(error).toBeNull();
    expect(rows).toHaveLength(6);
    for (const r of rows) {
      expect(r).toMatchObject({ subject: "german", exam_name: "German A1" });
      expect(new Set(r.options).size).toBe(4);
    }
    const house = rows[0]!;
    expect(house.options[house.correct_index]).toBe("house");
    expect(house.options).not.toContain("home, house"); // Would also be right.
    expect(parseQuestions(german).rows).toEqual(rows);
  });

  it("show the pinyin of Chinese words", () => {
    const list = "number,hsk_level,hanzi,pinyin,part_of_speech,english\n1,1,爱,ài,v.,to love";
    // One word is too few to make wrong options.
    expect(parseQuestions(list).problems).toHaveLength(1);
    const more = "\n2,1,吃,chī,v.,to eat\n3,1,去,qù,v.,to go\n4,1,看,kàn,v.,to look";
    expect(parseQuestions(list + more).rows[0]).toMatchObject({
      subject: "chinese",
      stem: "What does “爱” (ài) mean?",
      exam_name: "HSK 1",
    });
  });
});
