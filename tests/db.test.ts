import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Db } from "./db/harness";

let db: Db;
let admin: string;
let alice: string;
let bob: string;

const row = (n: number, extra: Record<string, unknown> = {}) => ({
  subject: "bangla",
  subject_guessed: false,
  stem: `প্রশ্ন ${n}`,
  options: ["ক১", "খ১", "গ১", "ঘ১"],
  correct_index: 1,
  exam_name: "Preliminary Exam",
  organisation: "47th BCS",
  year: 2025,
  page: 1,
  number: n,
  status: "live",
  review_note: "",
  import_key: `bcs-${n}`,
  ...extra,
});

async function upload(user: string, rows: unknown[]) {
  const [res] = await as<{ r: { added: number; updated: number; kept: number } }>(
    db,
    user,
    `select public.wifu_import_questions($1) as r`,
    [JSON.stringify(rows)],
  );
  return res!.r;
}

beforeAll(async () => {
  db = await createDb();
  admin = await createUser(db, "boss@example.com", "admin");
  alice = await createUser(db, "alice@example.com");
  bob = await createUser(db, "bob@example.com");
  await upload(admin, [
    ...Array.from({ length: 25 }, (_, i) => row(i + 1)),
    ...Array.from({ length: 10 }, (_, i) =>
      row(i + 1, { subject: "it", organisation: "BPSC", import_key: `other-${i}` }),
    ),
    row(99, { status: "review", correct_index: null, options: ["a", "", "c", "d"] }),
  ]);
});

interface Setup {
  subject?: string;
  marks?: number;
  negative?: number | null;
  part?: string;
}

async function begin(user: string | null, s: Setup): Promise<string> {
  const [res] = await as<{ id: string }>(
    db,
    user,
    `select public.wifu_start_exam($1, $2, $3, $4) as id`,
    [s.subject ?? "all", s.marks ?? 10, s.negative === undefined ? 0 : s.negative, s.part ?? ""],
  );
  return res!.id;
}

describe("questions", () => {
  it("are hidden from visitors and normal users", async () => {
    await expect(as(db, null, `select * from public.wifu_questions`)).rejects.toThrow(/denied/);
    expect(await as(db, alice, `select * from public.wifu_questions`)).toHaveLength(0);
    expect(await as(db, admin, `select * from public.wifu_questions`)).toHaveLength(36);
  });

  it("can only be uploaded, changed or deleted by admins", async () => {
    await expect(upload(alice, [row(1)])).rejects.toThrow(/forbidden/);
    await as(db, alice, `update public.wifu_questions set stem = 'hacked'`);
    await as(db, alice, `delete from public.wifu_questions`);
    const left = await db.query(`select 1 from public.wifu_questions where stem <> 'hacked'`);
    expect(left.rows).toHaveLength(36);
  });

  it("cannot go live while incomplete", async () => {
    await expect(upload(admin, [row(100, { correct_index: null })])).rejects.toThrow(/live_quest/);
    await expect(upload(admin, [row(100, { options: ["a", "", "c", "d"] })])).rejects.toThrow(
      /live_quest/,
    );
  });

  it("are updated by a second upload, except those edited on the site", async () => {
    await as(
      db,
      admin,
      `update public.wifu_questions set stem = 'edited here', edited = true
       where organisation = 'BPSC' and number = 1`,
    );
    const other = { subject: "it", organisation: "BPSC" };
    const res = await upload(admin, [
      row(1, { ...other, import_key: "other-0", stem: "from csv" }),
      row(2, { ...other, import_key: "other-1", stem: "from csv" }),
    ]);
    expect(res).toEqual({ added: 0, updated: 1, kept: 1 });
    const stems = await db.query<{ stem: string }>(
      `select stem from public.wifu_questions where organisation = 'BPSC' and number <= 2 order by number`,
    );
    expect(stems.rows.map((r) => r.stem)).toEqual(["edited here", "from csv"]);
  });

  it("keep their subject when a later upload only guesses it", async () => {
    const subjectAfter = async (extra: Record<string, unknown>) => {
      await upload(admin, [row(200, { status: "review", ...extra })]);
      const { rows } = await db.query<{ subject: string }>(
        `select subject from public.wifu_questions where import_key = md5('bcs-200')`,
      );
      return rows[0]!.subject;
    };
    expect(await subjectAfter({ subject: "math", subject_guessed: true })).toBe("math");
    expect(await subjectAfter({ subject: "iq", subject_guessed: true })).toBe("math");
    expect(await subjectAfter({ subject: "iq", subject_guessed: false })).toBe("iq");
    await db.query(`delete from public.wifu_questions where import_key = md5('bcs-200')`);
  });
});

describe("exams", () => {
  const start = async (user: string | null, subject: string, marks: number, negative = 0) =>
    begin(user, { subject, marks, negative });
  interface ExamJson {
    questions: { id: string; correct_index: number | null; source: string }[];
    correct: number;
    wrong: number;
    score: number;
  }
  const get = async (user: string, id: string) =>
    (await as<{ e: ExamJson }>(db, user, `select public.wifu_get_exam($1) as e`, [id]))[0]!.e;

  it("need a signed-in user and valid settings, and are shorter when few questions match", async () => {
    await expect(start(null, "bangla", 10)).rejects.toThrow(/denied/);
    await expect(start(alice, "bangla", 0)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "bangla", 101)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "nope", 10)).rejects.toThrow(/invalid_exam/);
    // 25 live Bangla questions; the one waiting for review does not count.
    const dave = await createUser(db, "dave@example.com");
    expect((await get(dave, await start(dave, "bangla", 26))).questions).toHaveLength(25);
    await expect(start(alice, "german", 10)).rejects.toThrow(/not_enough_questions/);
  });

  it("hide answers until submitted, then score one mark each", async () => {
    const id = await start(alice, "bangla", 10);
    const before = await get(alice, id);
    expect(before.questions).toHaveLength(10);
    expect(before.questions.every((q) => q.correct_index === null)).toBe(true);
    expect(before.questions[0]!.source).toBe("47th BCS · Preliminary Exam · 2025");
    await expect(get(bob, id)).rejects.toThrow(/exam_not_found/);

    const ids = before.questions.map((q) => q.id);
    const answers = Object.fromEntries([
      ...ids.slice(0, 6).map((q) => [q, 1]),
      ...ids.slice(6, 8).map((q) => [q, 0]),
      [ids[8], 7], // not a real option: counts as skipped
      [crypto.randomUUID(), 1], // not in this exam: ignored
    ]);
    const submit = (user: string, a: unknown) =>
      as(db, user, `select public.wifu_submit_exam($1, $2)`, [id, JSON.stringify(a)]);
    await expect(submit(bob, answers)).rejects.toThrow(/exam_not_found/);
    await submit(alice, answers);
    const after = await get(alice, id);
    expect(after).toMatchObject({ correct: 6, wrong: 2 });
    expect(after.questions.every((q) => q.correct_index === 1)).toBe(true);

    // Handing in again with better answers changes nothing.
    await submit(alice, Object.fromEntries(ids.map((q) => [q, 1])));
    expect((await get(alice, id)).correct).toBe(6);
  });

  it("take off the chosen negative mark for wrong answers only", async () => {
    for (const [negative, score] of [
      [0, 6],
      [0.25, 5.25],
      [0.5, 4.5],
      [0.75, 3.75],
    ] as const) {
      const user = await createUser(db, `erin${negative}@example.com`);
      const id = await start(user, "bangla", 10, negative);
      const ids = (await get(user, id)).questions.map((q) => q.id);
      // 6 right, 3 wrong, 1 skipped.
      const answers = Object.fromEntries(ids.slice(0, 9).map((q, i) => [q, i < 6 ? 1 : 0]));
      await as(db, user, `select public.wifu_submit_exam($1, $2)`, [id, JSON.stringify(answers)]);
      expect(await get(user, id)).toMatchObject({ correct: 6, wrong: 3, score });
    }
    for (const bad of [0.1, 1, -0.25, null]) {
      await expect(start(alice, "bangla", 10, bad as number)).rejects.toThrow(/invalid_exam/);
    }
  });

  it("are private and cannot be written directly", async () => {
    expect(await as(db, bob, `select * from public.wifu_attempts`)).toHaveLength(0);
    await expect(as(db, alice, `update public.wifu_attempts set correct = 100`)).rejects.toThrow(
      /denied/,
    );
  });
});

describe("subjects, retakes and revision", () => {
  interface Q {
    id: string;
    stem: string;
    source: string;
    also_in: string[];
    explanation: string | null;
  }
  const questions = async (user: string, id: string) =>
    (
      await as<{ e: { questions: Q[] } }>(db, user, `select public.wifu_get_exam($1) as e`, [id])
    )[0]!.e.questions;
  const submit = async (user: string, id: string, option: number | null) => {
    const qs = await questions(user, id);
    const answers = option === null ? {} : Object.fromEntries(qs.map((q) => [q.id, option]));
    await as(db, user, `select public.wifu_submit_exam($1, $2)`, [id, JSON.stringify(answers)]);
    return qs.map((q) => q.stem).sort();
  };
  const retake = async (user: string, id: string) =>
    (await as<{ id: string }>(db, user, `select public.wifu_retake_exam($1) as id`, [id]))[0]!.id;
  const left = async (user: string | null) =>
    (
      await as<{ s: Record<string, Record<string, number>> }>(
        db,
        user,
        `select public.wifu_parts() as s`,
      )
    )[0]!.s;
  const revision = async (user: string, result: string) =>
    (
      await as<{
        r: { counts: Record<string, number>; questions: { stem: string; answer: number }[] };
      }>(db, user, `select public.wifu_revision($1, 1) as r`, [result])
    )[0]!.r;
  let user: string;

  beforeAll(async () => {
    user = await createUser(db, "carol@example.com");
    const maths = (n: number, extra = {}) =>
      row(n, {
        subject: "math",
        organisation: "Test Bank",
        exam_name: "Officer",
        stem: `Sum ${n}`,
        import_key: `m-${n}`,
        ...extra,
      });
    await upload(admin, [
      ...Array.from({ length: 6 }, (_, i) => maths(i)),
      // The same question asked in another paper.
      maths(0, { organisation: "Copy Bank", stem: "sum  0?", import_key: "copy-0" }),
      ...["A2", "A1", "B1", "A1"].map((level, i) =>
        row(i, {
          subject: "german",
          organisation: "",
          exam_name: `German ${level}`,
          year: null,
          stem: `Wort ${i}`,
          import_key: `de-${i}`,
        }),
      ),
    ]);
  });

  it("only ask about the chosen subject, and leave languages out of the mix", async () => {
    const fresh = await createUser(db, "fay@example.com");
    const all = await questions(fresh, await begin(fresh, { marks: 100 }));
    expect(all.some((q) => q.stem.startsWith("Sum"))).toBe(true);
    expect(all.some((q) => q.stem.startsWith("Wort"))).toBe(false);
    expect(await left(null)).toMatchObject({
      math: { "": 6, "2025": 6 },
      german: { "": 4, "German A1": 2, "German A2": 1, "German B1": 1 },
      bangla: { "": 25 },
    });
  });

  it("never put two copies of a question in one exam, and name the other papers", async () => {
    const fresh = await createUser(db, "gus@example.com");
    const qs = await questions(fresh, await begin(fresh, { subject: "math", marks: 100 }));
    const copies = qs.filter((q) => /sum\s*0/i.test(q.stem));
    expect(qs).toHaveLength(6);
    expect(copies).toHaveLength(1);
    expect(copies[0]!.also_in).toHaveLength(1);
  });

  it("start languages at the easiest level", async () => {
    const qs = await questions(user, await begin(user, { subject: "german", marks: 2 }));
    expect(qs.map((q) => q.source)).toEqual(["German A1", "German A1"]);
  });

  it("never repeat a question, even from an unfinished exam, except in a retake", async () => {
    const first = await begin(user, { subject: "math", marks: 2 });
    await expect(retake(user, first)).rejects.toThrow(/exam_not_found/); // Not handed in yet.
    const second = await begin(user, { subject: "math", marks: 10 });
    const a = await submit(user, first, 0);
    const b = await submit(user, second, 1);
    expect([a.length, b.length]).toEqual([2, 4]);
    expect(new Set([...a, ...b].map((s) => s.toLowerCase().replace(/[\s?]/g, ""))).size).toBe(6);
    expect((await left(user)).math).toEqual({ "": 0, "2025": 0 });
    await expect(begin(user, { subject: "math" })).rejects.toThrow(/not_enough_questions/);
    expect((await revision(user, "wrong")).counts).toEqual({ wrong: 2, correct: 4, skipped: 0 });

    await expect(retake(bob, first)).rejects.toThrow(/exam_not_found/);
    const again = await retake(user, first);
    expect(again).not.toBe(first);
    expect(await submit(user, again, 1)).toEqual(a);
    expect((await revision(user, "correct")).counts).toEqual({ wrong: 0, correct: 6, skipped: 0 });
  });

  it("can be limited to one level or year", async () => {
    const fresh = await createUser(db, "hal@example.com");
    const b1 = await begin(fresh, { subject: "german", part: "German B1" });
    expect((await questions(fresh, b1)).map((q) => q.source)).toEqual(["German B1"]);
    expect((await left(fresh)).german).toMatchObject({ "": 3, "German B1": 0 });
    expect(
      await questions(fresh, await begin(fresh, { part: "2025", subject: "math" })),
    ).toHaveLength(6);
    await expect(begin(fresh, { part: "1999" })).rejects.toThrow(/not_enough_questions/);
  });

  it("are counted in every year they were asked, but once for the whole subject", async () => {
    const science = (n: number, stem: string, year: number) =>
      row(n, { subject: "science", stem, year, import_key: `sc-${n}` });
    await upload(admin, [
      science(1, "Light is fast", 2020),
      science(2, "light is  fast?", 2021),
      science(3, "Water is wet", 2021),
    ]);
    const fresh = await createUser(db, "ned@example.com");
    expect((await left(fresh)).science).toEqual({ "": 2, "2020": 1, "2021": 2 });
    await begin(fresh, { subject: "science", part: "2020" });
    expect((await left(fresh)).science).toEqual({ "": 1, "2020": 0, "2021": 1 });
  });

  it("can be revised by subject and level, showing only what was done", async () => {
    const fresh = await createUser(db, "max@example.com");
    const revise = async (subject: string, part: string) =>
      (
        await as<{
          r: { done: unknown; counts: { wrong: number }; questions: { source: string }[] };
        }>(db, fresh, `select public.wifu_revision('wrong', 1, $1, $2) as r`, [subject, part])
      )[0]!.r;
    expect((await revise("", "")).done).toEqual({});
    await submit(fresh, await begin(fresh, { subject: "german", marks: 3 }), 0);
    await submit(fresh, await begin(fresh, { subject: "math", marks: 2 }), 0);

    const all = await revise("", "");
    expect(all.done).toEqual({
      german: { "": 3, "German A1": 2, "German A2": 1 },
      math: { "": 2, "2025": 2 },
    });
    expect(all.counts.wrong).toBe(5);
    const a2 = await revise("german", "German A2");
    expect(a2.questions.map((q) => q.source)).toEqual(["German A2"]);
    expect(a2.counts.wrong).toBe(1);
    expect(a2.done).toEqual(all.done); // The choices stay the same.
    expect((await revise("math", "German A2")).questions).toEqual([]);
  });

  it("bring their questions back when deleted, but keep what other exams say", async () => {
    const fresh = await createUser(db, "ida@example.com");
    const remove = (who: string, id: string) =>
      as(db, who, `select public.wifu_delete_exam($1)`, [id]);
    const first = await begin(fresh, { subject: "math", marks: 2 });
    await submit(fresh, first, 0);
    const again = await retake(fresh, first);
    await submit(fresh, again, 1);
    const other = await begin(fresh, { subject: "math", marks: 3 });
    await submit(fresh, other, 0);

    await expect(remove(bob, first)).rejects.toThrow(/exam_not_found/);
    await remove(fresh, again);
    expect((await revision(fresh, "wrong")).counts).toEqual({ wrong: 5, correct: 0, skipped: 0 });
    expect((await left(fresh)).math![""]).toBe(1);
    await remove(fresh, first);
    expect((await revision(fresh, "wrong")).counts).toEqual({ wrong: 3, correct: 0, skipped: 0 });
    expect((await left(fresh)).math![""]).toBe(3);
  });

  it("are all cleared by a reset, for that user only", async () => {
    const before = (await revision(user, "correct")).counts;
    const fresh = await createUser(db, "jo@example.com");
    await submit(fresh, await begin(fresh, { subject: "math" }), 1);
    await as(db, fresh, `select public.wifu_reset()`);
    expect((await left(fresh)).math![""]).toBe(6);
    expect((await revision(fresh, "correct")).counts.correct).toBe(0);
    expect((await revision(user, "correct")).counts).toEqual(before);
    await expect(as(db, null, `select public.wifu_reset()`)).rejects.toThrow(/denied/);
  });

  it("are explained only after the exam, once per question and within a daily limit", async () => {
    const fresh = await createUser(db, "kim@example.com");
    const explain = async (who: string, q: string) =>
      (
        await as<{ e: { version?: string; explanation?: string; correct_index?: number } }>(
          db,
          who,
          `select public.wifu_explain($1) as e`,
          [q],
        )
      )[0]!.e;
    const id = await begin(fresh, { subject: "math", marks: 2 });
    const [one, two] = (await questions(fresh, id)).map((q) => q.id);
    await expect(explain(fresh, one!)).rejects.toThrow(/question_not_found/);
    await submit(fresh, id, 1);
    await expect(explain(bob, one!)).rejects.toThrow(/question_not_found/);
    const asked = await explain(fresh, one!);
    expect(asked.correct_index).toBe(1);
    await db.query(
      `insert into public.wifu_server_key (hash) values (encode(sha256('server'), 'hex'))`,
    );
    const save = async (text: string, secret: string) =>
      (
        await as<{ t: string }>(
          db,
          fresh,
          `select public.wifu_share_explanation($1, $2, $3, $4) as t`,
          [one, asked.version, text, secret],
        )
      )[0]!.t;
    await expect(save("fake", "guess")).rejects.toThrow(/forbidden/);
    await expect(save("fake", "")).rejects.toThrow(/forbidden/);
    expect(await save("Because.", "server")).toBe("Because.");
    expect(await save("Too late.", "server")).toBe("Because."); // One per question.
    expect(await explain(fresh, one!)).toEqual({ explanation: "Because." });

    // Another user gets the same one, without asking the AI, but only after the exam.
    const other = await createUser(db, "lee@example.com");
    const theirs = await begin(other, { subject: "math" });
    const seen = async () =>
      (await questions(other, theirs)).find((q) => q.id === one)?.explanation ?? null;
    expect(await seen()).toBeNull();
    await submit(other, theirs, 0);
    expect(await seen()).toBe("Because.");
    // A reset clears the user's progress, not the explanation.
    await as(db, other, `select public.wifu_reset()`);
    expect(await explain(fresh, one!)).toEqual({ explanation: "Because." });
    for (let i = 0; i < 99; i++) await explain(fresh, two!);
    await expect(explain(fresh, two!)).rejects.toThrow(/daily_limit/);
    expect(await explain(fresh, one!)).toEqual({ explanation: "Because." });
    await expect(as(db, fresh, `select * from public.wifu_explanations`)).rejects.toThrow(/denied/);
  });

  it("are private to each user", async () => {
    expect((await revision(bob, "correct")).questions).toHaveLength(0);
    await expect(as(db, user, `select * from public.wifu_stats`)).rejects.toThrow(/denied/);
    for (const internal of [
      `wifu_record_stats(gen_random_uuid())`,
      `wifu_seen(gen_random_uuid())`,
      `wifu_revision('wrong', '', '', null, 1)`,
    ]) {
      await expect(as(db, user, `select public.${internal}`)).rejects.toThrow(/denied/);
    }
  });
});

describe("adding questions", () => {
  const upload = "11111111-1111-4111-8111-111111111111";
  const send = async (who: string, rows: unknown[]) =>
    (
      await as<{ n: number }>(db, who, `select public.wifu_upload_rows($1, $2) as n`, [
        upload,
        JSON.stringify(rows),
      ])
    )[0]!.n;
  const finish = async (who: string, expected: number) =>
    (
      await as<{ r: { subject: string; part: string; n: number }[] }>(
        db,
        who,
        `select public.wifu_upload_finish($1, $2) as r`,
        [upload, expected],
      )
    )[0]!.r;
  const add = async (who: string, rows: unknown[]) => {
    const duplicates = await send(who, rows);
    return { added: await finish(who, rows.length - duplicates), duplicates };
  };
  const clear = (who: string) => as(db, who, `select public.wifu_upload_clear()`);
  const base = { subject: "science", options: ["w", "x", "y", "z"], year: 2026 };
  const q = (key: string, extra = {}) => row(1, { ...base, stem: key, import_key: key, ...extra });
  const word = (key: string, options: string[]) =>
    q(key, {
      subject: "german",
      exam_name: "German C2",
      organisation: "",
      year: null,
      stem: "What does “Eimer” mean?",
      options,
    });

  it("is for admins only", async () => {
    await expect(send(alice, [q("S1")])).rejects.toThrow(/forbidden/);
    await expect(finish(alice, 0)).rejects.toThrow(/forbidden/);
    await expect(clear(alice)).rejects.toThrow(/forbidden/);
  });

  it("shows a file only when all of it is in", async () => {
    const statuses = async () =>
      (
        await db.query<{ status: string }>(
          `select status from public.wifu_questions where stem like 'Half %'`,
        )
      ).rows.map((r) => r.status);
    const before = (await db.query(`select 1 from public.wifu_questions`)).rows.length;
    await send(admin, [q("Half 1"), q("Half 2")]);
    expect(await statuses()).toEqual(["review", "review"]); // Hidden.
    await expect(finish(admin, 3)).rejects.toThrow(/incomplete_upload/);
    expect(await statuses()).toEqual(["review", "review"]);
    await clear(admin);
    expect((await db.query(`select 1 from public.wifu_questions`)).rows).toHaveLength(before);
    // Uploading the file again is not blocked by the first try.
    expect((await add(admin, [q("Half 1"), q("Half 2")])).duplicates).toBe(0);
    await clear(admin);
    expect(await statuses()).toEqual(["live", "live"]);
  });

  it("puts each question in its place and skips every kind of duplicate", async () => {
    expect(
      await add(admin, [
        q("Light is?"),
        q("light  is", { import_key: "k2" }), // Only spaces, case and "?" differ.
        q("Light is?", { import_key: "k3", options: ["z", "w", "x", "y"], correct_index: 0 }), // Other order and answer.
        q("Light is?", { import_key: "k4", options: ["1", "2", "3", "4"] }), // Another question.
        word("g1", ["bucket", "b", "c", "d"]),
        word("g2", ["e", "pail", "g", "h"]), // The same word.
      ]),
    ).toEqual({
      added: [
        { subject: "german", part: "German C2", n: 1 },
        { subject: "science", part: "2026", n: 2 },
      ],
      duplicates: 3,
    });
    // The same place in a paper: never changed, even with other text.
    expect(await add(admin, [q("Changed", { import_key: "Light is?" })])).toEqual({
      added: [],
      duplicates: 1,
    });
    const { rows } = await db.query(`select 1 from public.wifu_questions where stem = 'Changed'`);
    expect(rows).toHaveLength(0);
  });
});
