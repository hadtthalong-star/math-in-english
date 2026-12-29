// Integration tests against the LOCAL Supabase stack only (npm run db:start).
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const URL_ = "http://127.0.0.1:54321";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const sql = (q: string) => execFileSync("psql", [DB, "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);

type User = { c: SupabaseClient; id: string };
async function user(name: string, grade = 9, role = "student"): Promise<User> {
  const c = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({
    email: `${name}.${run}@example.com`,
    password: "password-123",
    // `role` here is hostile input: it must be ignored.
    options: { data: { full_name: name, grade, role: "admin" } },
  });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => {
  expect(r.error).toBeNull();
  return r.data as NonNullable<D>;
};
const fails = (r: { error: { message: string } | null }, msg: string) => expect(r.error?.message).toContain(msg);

let ann: User, bob: User, young: User, teacher: User, other: User, admin: User;
let classId: string, topic: string, qs: string[], testId: string;

const testRow = (o = {}) => ({
  title_en: "T", title_vi: "T", grade: 9, class_id: classId, duration_minutes: 10, max_attempts: 1,
  show_answers: true, opens_at: null, closes_at: null, published: true, ...o,
});
const question = (o = {}) => ({
  topic_id: topic, type: "numeric", prompt_en: "Q", prompt_vi: "", options: [], answer: "7/2",
  explanation_en: "because", explanation_vi: "", difficulty: 1, ...o,
});
const makeTest = async (o = {}) =>
  ok(await teacher.c.rpc("save_test", { p_id: null, p: testRow(o), p_questions: qs.map((id, i) => ({ id, points: i + 1 })) })) as string;

beforeAll(async () => {
  [ann, bob, young, teacher, other, admin] = await Promise.all([
    user("ann"), user("bob"), user("young", 6), user("teacher", 9, "teacher"), user("other", 9, "teacher"), user("admin", 9, "admin"),
  ]);
  topic = ok(await teacher.c.from("topics").select("id").eq("grade", 9).limit(1).single()).id;
  const cls = ok(await teacher.c.from("classes")
    .insert({ name: "9A", grade: 9, school_year: "2026-2027", teacher_id: teacher.id, join_code: `X${run}`.toUpperCase() })
    .select("id, join_code").single());
  classId = cls.id;
  ok({ data: 1, error: (await ann.c.rpc("join_class", { p_code: cls.join_code.toLowerCase() })).error });
  qs = await Promise.all([
    question(), question({ type: "mcq", options: ["a", "b"], answer: "1" }), question({ type: "truefalse", answer: "false" }),
  ].map(async (p) => ok(await teacher.c.rpc("save_question", { p_id: null, p })) as string));
  testId = await makeTest();
}, 30000);

describe("accounts", () => {
  it("ignores a role sent at sign-up", async () => {
    expect(ok(await ann.c.from("profiles").select("role").eq("id", ann.id).single()).role).toBe("student");
  });
  it("lets nobody promote themselves", async () => {
    expect((await ann.c.from("profiles").update({ role: "admin" }).eq("id", ann.id)).error).not.toBeNull();
    fails(await teacher.c.rpc("admin_update_user", { p_user: teacher.id, p_name: "x", p_role: "admin", p_grade: null, p_active: true }), "NOT_ALLOWED");
    fails(await admin.c.rpc("admin_update_user", { p_user: admin.id, p_name: "x", p_role: "student", p_grade: null, p_active: true }), "SELF_DEMOTE");
  });
  it("hides students from each other and from other teachers", async () => {
    expect(ok(await ann.c.from("profiles").select("id").eq("id", bob.id))).toHaveLength(0);
    expect(ok(await other.c.from("profiles").select("id").eq("id", ann.id))).toHaveLength(0);
    expect(ok(await teacher.c.from("profiles").select("id").eq("id", ann.id))).toHaveLength(1);
  });
  it("gives signed-out visitors nothing", async () => {
    const anon = createClient(URL_, KEY, { auth: { persistSession: false } });
    expect((await anon.from("lessons").select("id")).error).not.toBeNull();
    expect((await anon.rpc("admin_stats")).error).not.toBeNull();
  });
  it("cuts off a locked account at once", async () => {
    const locked = await user("locked");
    ok({ data: 1, error: (await admin.c.rpc("admin_update_user", { p_user: locked.id, p_name: "L", p_role: "student", p_grade: 9, p_active: false })).error });
    expect(ok(await locked.c.from("lessons").select("id"))).toHaveLength(0);
    fails(await locked.c.rpc("join_class", { p_code: "x" }), "NOT_ALLOWED");
  });
});

describe("content", () => {
  it("is written by staff only, and by its owner", async () => {
    const p = { topic_id: topic, title_en: "L", title_vi: "L", content_en: "", content_vi: "", video_url: null, position: 1, published: false };
    expect((await ann.c.rpc("save_lesson", { p_id: null, p, p_vocab: [] })).error).not.toBeNull();
    const vocab = [{ term_en: "root", ipa: "", meaning_vi: "nghiệm", example_en: "" }];
    const id = ok(await teacher.c.rpc("save_lesson", { p_id: null, p, p_vocab: vocab }));
    fails(await other.c.rpc("save_lesson", { p_id: id, p, p_vocab: [] }), "NOT_ALLOWED");
    expect(ok(await ann.c.from("lessons").select("id").eq("id", id))).toHaveLength(0);
    expect(ok(await ann.c.from("vocabulary").select("id").eq("lesson_id", id))).toHaveLength(0);
    expect(ok(await teacher.c.from("vocabulary").select("id").eq("lesson_id", id))).toHaveLength(1);
  });
  it("rejects an answer that does not fit the type", async () => {
    fails(await teacher.c.rpc("save_question", { p_id: null, p: question({ answer: "abc" }) }), "BAD_ANSWER");
    fails(await teacher.c.rpc("save_question", { p_id: null, p: question({ type: "mcq", options: ["a", "b"], answer: "2" }) }), "BAD_ANSWER");
  });
});

describe("numeric answers", () => {
  it.each([["3,5", "7/2", "t"], [" 3.50 ", "7/2", "t"], ["14/4", "3.5", "t"], ["−2", "-2", "t"], ["3.6", "7/2", "f"], ["1/0", "7/2", "f"], ["", "0", "f"], ["x", "0", "f"]])(
    "%s against %s", (given, key, expected) => {
      expect(sql(`select private.is_right('numeric', '${given}', '${key}')`)).toBe(expected);
    });
});

describe("tests", () => {
  it("are visible only to the class they are for", async () => {
    expect(ok(await bob.c.from("tests").select("id").eq("id", testId))).toHaveLength(0);
    fails(await bob.c.rpc("start_attempt", { p_test: testId }), "NOT_ALLOWED");
    fails(await young.c.rpc("start_attempt", { p_test: testId }), "NOT_ALLOWED");
  });
  it("never expose questions early or keys at all", async () => {
    expect(ok(await ann.c.from("questions").select("id").in("id", qs))).toHaveLength(0);
    expect(ok(await ann.c.from("question_keys").select("answer"))).toHaveLength(0);
  });
  it("run from start to graded result", async () => {
    const ids = await Promise.all([1, 2, 3].map(() => ann.c.rpc("start_attempt", { p_test: testId })));
    const attempt = ids[0].data as string;
    expect(new Set(ids.map((r) => r.data)).size).toBe(1); // double clicks share one attempt
    expect(ok(await ann.c.from("questions").select("id").in("id", qs))).toHaveLength(3);
    expect(ok(await ann.c.rpc("attempt_review", { p_attempt: attempt }))).toHaveLength(0);
    for (const [q, r] of [[qs[0], "9"], [qs[0], "3,5"], [qs[1], "1"], [qs[2], "true"]])
      expect((await ann.c.rpc("save_answer", { p_attempt: attempt, p_question: q, p_response: r })).error).toBeNull();
    fails(await bob.c.rpc("save_answer", { p_attempt: attempt, p_question: qs[0], p_response: "1" }), "NOT_ALLOWED");
    expect((await ann.c.from("attempts").update({ score: 99 }).eq("id", attempt)).error).not.toBeNull();
    fails(await bob.c.rpc("submit_attempt", { p_attempt: attempt }), "NOT_ALLOWED");
    expect((await ann.c.rpc("submit_attempt", { p_attempt: attempt })).error).toBeNull();
    const row = ok(await ann.c.from("attempts").select("score, max_score").eq("id", attempt).single());
    expect(row).toEqual({ score: 3, max_score: 6 });
    fails(await ann.c.rpc("save_answer", { p_attempt: attempt, p_question: qs[2], p_response: "false" }), "TIME_UP");
    expect(ok(await ann.c.rpc("attempt_review", { p_attempt: attempt }))).toHaveLength(3);
    fails(await ann.c.rpc("start_attempt", { p_test: testId }), "NO_ATTEMPTS_LEFT");
    expect(ok(await teacher.c.from("attempts").select("id").eq("id", attempt))).toHaveLength(1);
    expect(ok(await other.c.from("attempts").select("id").eq("id", attempt))).toHaveLength(0);
    expect(ok(await bob.c.from("attempts").select("id").eq("id", attempt))).toHaveLength(0);
    fails(await teacher.c.rpc("save_test", { p_id: testId, p: testRow(), p_questions: [{ id: qs[0], points: 1 }] }), "TEST_HAS_ATTEMPTS");
    expect((await teacher.c.rpc("save_test", { p_id: testId, p: testRow({ title_en: "New" }), p_questions: null })).error).toBeNull();
    const [r] = ok(await teacher.c.rpc("class_report", { p_class: classId })) as { test_avg: number }[];
    expect(r.test_avg).toBe(5);
    expect(ok(await other.c.rpc("class_report", { p_class: classId }))).toHaveLength(0);
  });
  it("grade what was saved when time runs out", async () => {
    const id = await makeTest();
    const attempt = ok(await ann.c.rpc("start_attempt", { p_test: id })) as string;
    await ann.c.rpc("save_answer", { p_attempt: attempt, p_question: qs[0], p_response: "3.5" });
    sql(`update attempts set expires_at = now() - interval '1 minute' where id = '${attempt}'`);
    fails(await ann.c.rpc("save_answer", { p_attempt: attempt, p_question: qs[1], p_response: "1" }), "TIME_UP");
    expect((await teacher.c.rpc("finalize_expired", { p_test: id })).error).toBeNull();
    expect(ok(await teacher.c.from("attempts").select("score").eq("id", attempt).single()).score).toBe(1);
  });
  it("respect the window and hold answers back until closing", async () => {
    const later = await makeTest({ opens_at: new Date(Date.now() + 3600e3).toISOString() });
    fails(await ann.c.rpc("start_attempt", { p_test: later }), "TEST_CLOSED");
    const open = await makeTest({ closes_at: new Date(Date.now() + 3600e3).toISOString() });
    const attempt = ok(await ann.c.rpc("start_attempt", { p_test: open }));
    await ann.c.rpc("submit_attempt", { p_attempt: attempt });
    expect(ok(await ann.c.rpc("attempt_review", { p_attempt: attempt }))).toHaveLength(0);
  });
  it("cannot be published empty", async () => {
    fails(await teacher.c.rpc("save_test", { p_id: null, p: testRow(), p_questions: [] }), "TEST_EMPTY");
  });
});

describe("projects", () => {
  it("go from upload to grade, privately", async () => {
    const rubric = [{ en: "Maths", vi: "Toán", max: 6 }, { en: "English", vi: "Tiếng Anh", max: 4 }];
    const project = ok(await teacher.c.from("projects")
      .insert({ title_en: "P", title_vi: "P", grade: 9, class_id: classId, rubric, published: true }).select("id").single()).id;
    const path = `${project}/${ann.id}/a.pdf`;
    const pdf = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    const bucket = (u: User) => u.c.storage.from("project-files");
    expect((await bucket(ann).upload(path, pdf)).error).toBeNull();
    expect((await bucket(ann).upload(`${project}/${ann.id}/x.html`, new Blob(["x"], { type: "text/html" }))).error).not.toBeNull();
    expect((await bucket(bob).upload(`${project}/${ann.id}/b.pdf`, pdf)).error).not.toBeNull();
    expect((await bucket(bob).upload(`${project}/${bob.id}/b.pdf`, pdf)).error).not.toBeNull();
    const send = (u: User, o = {}) => u.c.rpc("submit_project", { p_project: project, p_content: "Hi", p_link: null, p_files: [{ path, name: "a.pdf" }], ...o });
    fails(await send(bob), "NOT_ALLOWED");
    fails(await send(ann, { p_content: " ", p_files: [] }), "EMPTY_SUBMISSION");
    expect((await send(ann)).error).toBeNull();
    expect((await bucket(teacher).createSignedUrl(path, 60)).error).toBeNull();
    expect((await bucket(bob).createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await bucket(other).createSignedUrl(path, 60)).error).not.toBeNull();
    const sub = ok(await teacher.c.from("submissions").select("id").eq("project_id", project).single()).id;
    const mark = (u: User, s: unknown) => u.c.rpc("grade_submission", { p_submission: sub, p_scores: s, p_feedback: "Good" });
    fails(await mark(other, [5, 4]), "NOT_ALLOWED");
    fails(await mark(ann, [6, 4]), "NOT_ALLOWED");
    for (const bad of [[7, 4], [5], [5, -1], ["5", 4], null]) fails(await mark(teacher, bad), "BAD_SCORE");
    expect((await mark(teacher, [5, 3.5])).error).toBeNull();
    expect(ok(await ann.c.from("submissions").select("score, feedback").eq("id", sub).single())).toEqual({ score: 8.5, feedback: "Good" });
    fails(await send(ann), "NOT_ALLOWED"); // graded work is final
    fails(await teacher.c.from("projects").update({ rubric: rubric.slice(1) }).eq("id", project), "RUBRIC_IN_USE");
  });
});

describe("practice", () => {
  it("gives feedback on practice questions and nothing else", async () => {
    const q = ok(await teacher.c.rpc("save_question", { p_id: null, p: question({ practice: true }) })) as string;
    expect(ok(await bob.c.from("questions").select("id").eq("id", q))).toHaveLength(1);
    expect(ok(await bob.c.from("question_keys").select("answer").eq("question_id", q))).toHaveLength(0);
    const check = (u: User, id: string, r: string) => u.c.rpc("check_practice", { p_question: id, p_response: r });
    expect(ok(await check(bob, q, "1"))[0]).toMatchObject({ correct: false, answer: "7/2" });
    expect(ok(await check(bob, q, "3,5"))[0].correct).toBe(true);
    expect(ok(await bob.c.from("practice_answers").select("tries, correct").eq("question_id", q).single())).toEqual({ tries: 2, correct: true });
    expect(ok(await ann.c.from("practice_answers").select("tries").eq("question_id", q))).toHaveLength(0);
    expect(ok(await other.c.from("practice_answers").select("tries").eq("question_id", q))).toHaveLength(0);
    expect((await bob.c.from("practice_answers").insert({ student_id: bob.id, question_id: qs[0], correct: true })).error).not.toBeNull();
    fails(await check(bob, qs[0], "1"), "NOT_ALLOWED"); // a test question
    fails(await check(teacher, q, "1"), "NOT_ALLOWED");
  });
  it("never shares questions with class tests", async () => {
    const q = ok(await teacher.c.rpc("save_question", { p_id: null, p: question({ practice: true }) })) as string;
    const save = (id: string | null, o: object, list: unknown) => teacher.c.rpc("save_test", { p_id: id, p: testRow(o), p_questions: list });
    fails(await save(null, {}, [{ id: q, points: 1 }]), "PRACTICE_IN_TEST");
    fails(await teacher.c.rpc("save_question", { p_id: qs[0], p: question({ practice: true }) }), "PRACTICE_IN_TEST");
    const wide = ok(await save(null, { class_id: null, published: false }, [{ id: q, points: 1 }])) as string;
    fails(await save(wide, { published: false }, null), "PRACTICE_IN_TEST");
    expect((await save(wide, { published: false }, [{ id: qs[0], points: 1 }])).error).toBeNull(); // both changed together
  });
});

describe("classes", () => {
  it("belong to their teacher; admins manage all", async () => {
    const edit = (u: User, o: object) => u.c.from("classes").update(o).eq("id", classId).select("id");
    expect(ok(await other.c.from("classes").select("id").eq("id", classId))).toHaveLength(0);
    expect(ok(await edit(other, { name: "x" }))).toHaveLength(0);
    expect(ok(await edit(ann, { name: "x" }))).toHaveLength(0);
    expect((await edit(teacher, { teacher_id: other.id })).error).not.toBeNull(); // only admins hand classes over
    expect(ok(await edit(admin, { name: "9A" }))).toHaveLength(1);
    expect((await ann.c.from("classes").insert({ name: "x", grade: 9, school_year: "2026-2027", teacher_id: ann.id, join_code: `Y${run}` })).error).not.toBeNull();
    expect((await bob.c.from("enrollments").insert({ class_id: classId, student_id: bob.id })).error).not.toBeNull();
    expect(ok(await other.c.from("enrollments").delete().eq("class_id", classId).select())).toHaveLength(0);
  });
  it("stop accepting an old code", async () => {
    const old = ok(await teacher.c.from("classes").select("join_code").eq("id", classId).single()).join_code;
    ok(await teacher.c.from("classes").update({ join_code: `Z${run}`.toUpperCase() }).eq("id", classId).select("id"));
    fails(await bob.c.rpc("join_class", { p_code: old }), "BAD_CODE");
  });
});

it("every public table has row level security and is closed to visitors", () => {
  expect(sql("select string_agg(relname, ',') from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).toBe("");
  expect(sql("select count(*) from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', c.oid, 'select, insert, update, delete')")).toBe("0");
  expect(sql("select count(*) from pg_proc p where pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')")).toBe("0");
});

it("asks for the current password on a signed-in change", async () => {
  expect((await young.c.auth.updateUser({ password: "another-pass-1" })).error).not.toBeNull();
  expect((await young.c.auth.updateUser({ password: "another-pass-1", current_password: "wrong-one" })).error).not.toBeNull();
  expect((await young.c.auth.updateUser({ password: "another-pass-1", current_password: "password-123" })).error).toBeNull();
});

it("reports to admins only", async () => {
  fails(await teacher.c.rpc("admin_stats"), "NOT_ALLOWED");
  expect(ok(await admin.c.rpc("admin_stats")).by_grade).toHaveLength(4);
});
