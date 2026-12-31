import { beforeAll, describe, expect, it } from "vitest";
import { as, createDb, createUser, type Db } from "./db/harness";

let db: Db;
let admin: string;
let alice: string;
let bob: string;

const row = (n: number, extra: Record<string, unknown> = {}) => ({
  exam_type: "bcs",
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
      row(i + 1, { exam_type: "other", organisation: "BPSC", import_key: `other-${i}` }),
    ),
    row(99, { status: "review", correct_index: null, options: ["a", "", "c", "d"] }),
  ]);
});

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
    const other = { exam_type: "other", organisation: "BPSC" };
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
});

describe("exams", () => {
  const start = async (user: string | null, type: string, marks: number, negative = 0) =>
    (
      await as<{ id: string }>(db, user, `select public.wifu_start_exam($1, $2, $3) as id`, [
        type,
        marks,
        negative,
      ])
    )[0]!.id;
  interface ExamJson {
    questions: { id: string; correct_index: number | null; source: string }[];
    correct: number;
    wrong: number;
    score: number;
  }
  const get = async (user: string, id: string) =>
    (await as<{ e: ExamJson }>(db, user, `select public.wifu_get_exam($1) as e`, [id]))[0]!.e;

  it("need a signed-in user, 10 to 100 marks and enough questions", async () => {
    await expect(start(null, "bcs", 10)).rejects.toThrow(/denied/);
    await expect(start(alice, "bcs", 9)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "bcs", 101)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "nope", 10)).rejects.toThrow(/invalid_exam/);
    // 25 live BCS questions; the one waiting for review does not count.
    await expect(start(alice, "bcs", 26)).rejects.toThrow(/not_enough_questions/);
  });

  it("hide answers until submitted, then score one mark each", async () => {
    const id = await start(alice, "bcs", 10);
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
      const id = await start(alice, "bcs", 10, negative);
      const ids = (await get(alice, id)).questions.map((q) => q.id);
      // 6 right, 3 wrong, 1 skipped.
      const answers = Object.fromEntries(ids.slice(0, 9).map((q, i) => [q, i < 6 ? 1 : 0]));
      await as(db, alice, `select public.wifu_submit_exam($1, $2)`, [id, JSON.stringify(answers)]);
      expect(await get(alice, id)).toMatchObject({ correct: 6, wrong: 3, score });
    }
    for (const bad of [0.1, 1, -0.25, null]) {
      await expect(start(alice, "bcs", 10, bad as number)).rejects.toThrow(/invalid_exam/);
    }
  });

  it("are private and cannot be written directly", async () => {
    expect(await as(db, bob, `select * from public.wifu_attempts`)).toHaveLength(0);
    await expect(as(db, alice, `update public.wifu_attempts set correct = 100`)).rejects.toThrow(
      /denied/,
    );
  });
});
