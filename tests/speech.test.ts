import { expect, it } from "vitest";
import { parseSettings } from "@/lib/settings";
import { speechParts } from "@/lib/speech";

it("reads each language with its own voice", () => {
  expect(speechParts("What does “Haus” mean?", true)).toEqual([
    { text: "What does", lang: "en-US" },
    { text: "“Haus”", lang: "de-DE" },
    { text: "mean?", lang: "en-US" },
  ]);
  expect(speechParts("What does “爱” (ài) mean?").map((p) => p.lang)).toEqual([
    "en-US",
    "zh-CN",
    "en-US",
  ]);
  expect(speechParts("বাংলাদেশের রাজধানী কোনটি? CPU কী?").map((p) => p.lang)).toEqual([
    "bn-BD",
    "en-US",
    "bn-BD",
  ]);
  expect(speechParts("42")).toEqual([{ text: "42", lang: "en-US" }]);
  expect(speechParts("___")).toEqual([]);
});

it("keeps a saved level or year only for a subject that has it", () => {
  const part = (subject: string, part: string) =>
    parseSettings(JSON.stringify({ subject, part })).part;
  expect(part("german", "German A1")).toBe("German A1");
  expect(part("chinese", "HSK 6")).toBe("HSK 6");
  expect(part("all", "2021")).toBe("2021");
  expect(part("german", "2021")).toBe("");
  expect(part("it", "HSK 1")).toBe("");
});
