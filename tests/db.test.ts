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

interface Setup {
  type?: string;
  marks?: number;
  negative?: number;
  pool?: string;
  repeat?: number;
  org?: string;
  position?: string;
  year?: number | null;
}

async function begin(user: string | null, s: Setup): Promise<string> {
  const [res] = await as<{ id: string }>(
    db,
    user,
    `select public.wifu_start_exam($1, $2, $3, $4, $5, $6, $7, $8) as id`,
    [
      s.type ?? "all",
      s.marks ?? 10,
      s.negative === undefined ? 0 : s.negative,
      s.pool ?? "mix",
      s.repeat ?? 0,
      s.org ?? "",
      s.position ?? "",
      s.year ?? null,
    ],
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
    begin(user, { type, marks, negative });
  interface ExamJson {
    questions: { id: string; correct_index: number | null; source: string }[];
    correct: number;
    wrong: number;
    score: number;
  }
  const get = async (user: string, id: string) =>
    (await as<{ e: ExamJson }>(db, user, `select public.wifu_get_exam($1) as e`, [id]))[0]!.e;

  it("need a signed-in user and valid settings, and are shorter when few questions match", async () => {
    await expect(start(null, "bcs", 10)).rejects.toThrow(/denied/);
    await expect(start(alice, "bcs", 0)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "bcs", 101)).rejects.toThrow(/invalid_exam/);
    await expect(start(alice, "nope", 10)).rejects.toThrow(/invalid_exam/);
    // 25 live BCS questions; the one waiting for review does not count.
    expect((await get(alice, await start(alice, "bcs", 26))).questions).toHaveLength(25);
    await expect(begin(alice, { org: "Nobody" })).rejects.toThrow(/not_enough_questions/);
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

describe("filters, repeats and revision", () => {
  interface Q {
    id: string;
    stem: string;
    source: string;
    also_in: string[];
  }
  const questions = async (user: string, id: string) =>
    (
      await as<{ e: { questions: Q[] } }>(db, user, `select public.wifu_get_exam($1) as e`, [id])
    )[0]!.e.questions;
  const take = async (user: string, setup: Setup, option: number | null) => {
    const id = await begin(user, setup);
    const qs = await questions(user, id);
    const answers = option === null ? {} : Object.fromEntries(qs.map((q) => [q.id, option]));
    await as(db, user, `select public.wifu_submit_exam($1, $2)`, [id, JSON.stringify(answers)]);
    return qs.map((q) => q.stem).sort();
  };
  const revision = async (user: string, result: string, org = "") =>
    (
      await as<{
        r: {
          counts: Record<string, number>;
          questions: { stem: string; answer: number; repeats_left: number; times_wrong: number }[];
        };
      }>(db, user, `select public.wifu_revision($1, $2, '', null, 1) as r`, [result, org])
    )[0]!.r;
  const org = "Test Bank";
  let user: string;

  beforeAll(async () => {
    user = await createUser(db, "carol@example.com");
    await upload(admin, [
      ...Array.from({ length: 6 }, (_, i) =>
        row(i, {
          exam_type: "other",
          organisation: org,
          exam_name: i < 2 ? "Officer" : "Clerk",
          year: 2020 + i,
          stem: `Bank question ${i}`,
          import_key: `tb-${i}`,
        }),
      ),
      // The same question asked in another paper.
      row(1, {
        exam_type: "other",
        organisation: "Copy Bank",
        exam_name: "Officer",
        year: 2024,
        stem: "bank  question 0?",
        import_key: "copy-0",
      }),
    ]);
  });

  it("choose by company, position and year", async () => {
    const pick = async (s: Setup) => (await questions(user, await begin(user, s))).length;
    expect(await pick({ org })).toBe(6);
    expect(await pick({ org, position: "Officer" })).toBe(2);
    expect(await pick({ org, year: 2023 })).toBe(1);
    const [res] = await as<{ f: { organisation: string; mix: number; new: number }[] }>(
      db,
      user,
      `select public.wifu_filters() as f`,
    );
    const mine = res!.f.filter((f) => f.organisation === org);
    expect(mine.reduce((n, f) => n + f.mix, 0)).toBe(6);
    await expect(as(db, null, `select public.wifu_filters()`)).rejects.toThrow(/denied/);
  });

  it("never put two copies of a question in one exam, and name the other papers", async () => {
    const qs = await questions(
      user,
      await begin(user, { type: "other", position: "Officer", marks: 100 }),
    );
    const copies = qs.filter((q) => /question\s*0/i.test(q.stem));
    expect(copies).toHaveLength(1);
    expect(copies[0]!.also_in).toHaveLength(1);
  });

  it("show unseen questions before seen ones", async () => {
    const first = await take(user, { org, marks: 3 }, 1);
    const second = await take(user, { org, marks: 3 }, 1);
    expect(new Set([...first, ...second]).size).toBe(6);
    await expect(begin(user, { org, pool: "new" })).rejects.toThrow(/not_enough_questions/);
    expect((await revision(user, "correct", org)).counts).toEqual({
      wrong: 0,
      correct: 6,
      skipped: 0,
    });
  });

  it("bring a wrong question back until it was right the chosen number of times", async () => {
    const one = { org, year: 2025 };
    const [missed] = await take(user, { ...one, repeat: 2 }, 0);
    let wrong = await revision(user, "wrong", org);
    expect(wrong.questions).toMatchObject([
      { stem: missed, answer: 0, repeats_left: 2, times_wrong: 1 },
    ]);
    expect(await take(user, { org, pool: "wrong" }, null)).toEqual([missed]);
    // Skipping it changed nothing. It now leads the next two short exams, then stops.
    expect(await take(user, { org, marks: 1, repeat: 2 }, 1)).toEqual([missed]);
    expect(await take(user, { org, marks: 1, repeat: 2 }, 1)).toEqual([missed]);
    expect(await take(user, { org, marks: 1, repeat: 2 }, 1)).not.toEqual([missed]);
    wrong = await revision(user, "wrong", org);
    expect(wrong.questions).toHaveLength(0);
  });

  it("are private to each user", async () => {
    expect((await revision(bob, "correct")).questions).toHaveLength(0);
    await expect(as(db, user, `select * from public.wifu_stats`)).rejects.toThrow(/denied/);
    await expect(
      as(db, user, `select public.wifu_record_stats(gen_random_uuid())`),
    ).rejects.toThrow(/denied/);
  });
});
