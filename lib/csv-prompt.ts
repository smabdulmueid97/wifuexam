import { SUBJECTS } from "./subjects";

export const CSV_HEADER =
  "subject,level,company name,position,year,question,option a,option b,option c,option d,answer,note";

export const CSV_EXAMPLE = `${CSV_HEADER}
it,,Bangladesh Bank,Assistant Programmer,2024,"Which memory is volatile, and loses its data without power?",ROM,RAM,Hard disk,Flash drive,b,
bangla,,Bangladesh Public Service Commission,47th BCS Preliminary,2025,"কোনটি শুদ্ধ বানান?",মুহুর্ত,মূহুর্ত,মুহূর্ত,মূহূর্ত,c,
math,,Sonali Bank Limited,Officer,,What is 15% of 200?,20,25,30,35,c,Answer note: the source gave no answer; worked out by AI.
german,A1,,,,What does “Haus” mean?,tree,house,dog,to go,b,
chinese,HSK 1,,,,What does “爱” (ài) mean?,to eat,to go,to see,to love,d,`;

/** Given to an AI together with a PDF or CSV. The answer is a file that lib/csv.ts reads. */
export const CSV_PROMPT = `Turn the file I give you (a PDF, CSV, picture or text) into one CSV file of multiple-choice questions. A program reads your CSV without a person checking it, so follow every rule exactly.

OUTPUT
- Give me a downloadable .csv file, UTF-8. If you cannot make files, give one code block with only the CSV in it.
- The first line is exactly this header:
${CSV_HEADER}
- One question per line, always 12 columns in this order. Leave a column empty if it does not apply, but keep its comma.
- Put double quotes around every value that contains a comma, a double quote or a line break. Write a double quote inside a value as two double quotes ("").

COLUMNS
1. subject: required. Exactly one of: ${Object.keys(SUBJECTS).join(", ")}
   it = computers, programming, networks. engineering = electrical, electronic, mechanical, civil. english = English grammar, vocabulary, literature. bangla = Bangla grammar and literature. math = mathematics. iq = mental ability, series, analogy. science = physics, chemistry, biology, general science. gk = Bangladesh and world affairs, history, everything else. chinese, german = learning that language.
   Choose by what each question asks, not by the paper it is in.
2. level: required for german (A1, A2, B1, B2, C1 or C2) and chinese (HSK 1, HSK 2, HSK 3, HSK 4, HSK 5 or HSK 6). Take it from the file; if the file does not say, choose the level that fits the word. Empty for all other subjects.
3. company name: the organisation that held the exam, full name, always spelled the same way. Empty if unknown.
4. position: the job or exam name, such as Assistant Programmer or 47th BCS Preliminary. Empty if unknown.
5. year: the year of the exam, 4 digits such as 2024. Empty if the file does not say. Never guess it.
   Company, position and year are often only in a heading. Repeat them on every question under that heading.
6. question: the full question in its original language, without its number.
7-10. option a, option b, option c, option d: exactly four different options, none empty, without the letters a, b, c, d in front.
11. answer: only one letter, a, b, c or d. It must point to the right option in your own line.
12. note: normally empty. See below.

RULES
- Include every question in the file, from the first page to the last. Do not skip, shorten, translate or reword any.
- Copy the text exactly. Correct only clear scanning mistakes.
- Use the answer given in the file. Look for an answer key at the end of a page, chapter or the file.
- If the file gives no answer, work it out carefully and write in note: Answer note: the source gave no answer; worked out by AI.
- If the file's answer is clearly wrong, keep it and write in note: Answer note: the source's answer may be wrong, followed by the reason.
- If a question has fewer than four options, write believable wrong ones and say so in note, starting with "Answer note:". If it has more than four, drop wrong ones until four are left.
- If a question is about a passage, include the needed part of the passage in the question. If it needs a picture that words cannot replace, leave it out and tell me its number after the file.
- Write formulas in plain text, such as x² + 3x, √2, H₂O, 3/4. No LaTeX, Markdown or HTML.
- Include each question only once, even if the file repeats it.

WORD LISTS (German or Chinese vocabulary)
- Make one question for each word, in exactly this form, with these curly quotes:
  German: What does “Haus” mean?
  Chinese: What does “爱” (ài) mean?
- The right option is the English meaning. The other three are meanings of other words of the same kind and level that are clearly wrong. Put the right option at a different letter each time.

LONG FILES
- If everything does not fit in one answer, stop after a complete line and say "Say continue for the next part". Give each part as its own CSV with the header. Never leave questions out to save space.

EXAMPLE
${CSV_EXAMPLE}

BEFORE YOU ANSWER, check that every line has 12 columns, a subject from the list, four different options and an answer of a, b, c or d, and that the number of lines matches the number of questions in the file. After the file, tell me that number.`;
