// Test Center and group projects against the LOCAL Supabase stack.
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);
type User = { c: SupabaseClient; id: string };
async function user(name: string, role = "student"): Promise<User> {
  const c = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `c-${name}.${run}@example.com`, password: "password-123", options: { data: { full_name: name, grade: 8 } } });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => { expect(r.error).toBeNull(); return r.data as NonNullable<D>; };
const fine = (r: { error: unknown }) => expect(r.error).toBeNull();
const fails = (r: { error: { message: string } | null }, msg: string) => expect(r.error?.message).toContain(msg);

let ann: User, bob: User, cat: User, out: User, teacher: User, other: User;
let cls: string, topic: string, lesson: string, section: string, otherTopic: string;
const save = async (o: object) => ok(await teacher.c.rpc("save_question", { p_id: null, p: { topic_id: topic, type: "numeric", prompt_en: `Q ${run}`, prompt_vi: "", options: [], answer: "5", explanation_en: "", explanation_vi: "", difficulty: 1, ...o } })) as string;
const testRow = (o = {}) => ({ title_en: "C", title_vi: "C", kind: "progress", grade: 8, topic_id: null, lesson_id: null, class_id: cls, duration_minutes: 10, max_attempts: 2, show_answers: true, opens_at: null, closes_at: null, published: true, ...o });
const saveTest = (o: object, ids: string[]) => teacher.c.rpc("save_test", { p_id: null, p: testRow(o), p_questions: ids.map((id) => ({ id, points: 2 })) });

beforeAll(async () => {
  [ann, bob, cat, out, teacher, other] = await Promise.all([user("ann"), user("bob"), user("cat"), user("out"), user("teacher", "teacher"), user("other", "teacher")]);
  topic = ok(await teacher.c.from("topics").select("id").eq("grade", 8).limit(1).single()).id;
  otherTopic = ok(await teacher.c.from("topics").select("id").eq("grade", 9).limit(1).single()).id;
  const c = ok(await teacher.c.from("classes").insert({ name: "8C", grade: 8, school_year: "2026-2027", teacher_id: teacher.id, join_code: `C${run}`.toUpperCase() }).select("id, join_code").single());
  cls = c.id;
  for (const u of [ann, bob, cat]) fine(await u.c.rpc("join_class", { p_code: c.join_code }));
  lesson = ok(await teacher.c.from("lessons").insert({ topic_id: topic, title_en: `L ${run}`, title_vi: `L ${run}`, position: 900 }).select("id").single()).id;
  const source = sql(`insert into material_sources (title, file_name, kind, size_bytes, sha256, grade, uploaded_by, rights) values ('C ${run}', 'c.docx', 'docx', 1, md5('${run}') || md5('${run}'), 8, '${teacher.id}', 'permitted') returning id`);
  section = sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, title, at_from, at_to, blocks, status, published, lesson_id) values ('${source}', 1, 8, 'mini_project', 1, 1, 'P', 'p1', 'p1', '[]', 'approved', true, '${lesson}') returning id`);
}, 30000);

describe("kinds of test", () => {
  it("need the right place in the programme", async () => {
    const q = await save({});
    for (const o of [{ kind: "lesson" }, { kind: "exit" }, { kind: "chapter" }, { kind: "chapter", topic_id: otherTopic }]) fails(await saveTest(o, [q]), "BAD_SCOPE");
    expect((await saveTest({ kind: "quiz" }, [q])).error).not.toBeNull();
    for (const o of [{ kind: "placement" }, { kind: "progress" }, { kind: "chapter", topic_id: topic }]) ok(await saveTest(o, [q]));
    for (const kind of ["lesson", "exit"]) {
      const id = ok(await saveTest({ kind, lesson_id: lesson }, [q]));
      expect(ok(await teacher.c.from("tests").select("kind, topic_id").eq("id", id).single())).toEqual({ kind, topic_id: topic });
    }
  });
  it("check questions by type", async () => {
    const bad = (o: object) => teacher.c.rpc("save_question", { p_id: null, p: { topic_id: topic, prompt_en: "x", prompt_vi: "", options: [], difficulty: 1, answer: "", ...o } });
    fails(await bad({ type: "text", answer: " . " }), "BAD_ANSWER");
    fails(await bad({ type: "open", practice: true }), "PRACTICE_OPEN");
    fails(await bad({ type: "numeric", answer: "1", lesson_id: lesson, topic_id: otherTopic }), "BAD_SCOPE");
    ok(await bad({ type: "open" }));
  });
});

describe("marking", () => {
  let id: string, qs: string[], attempt: string;
  const take = async (u: User, answers: string[]) => {
    const a = ok(await u.c.rpc("start_attempt", { p_test: id })) as string;
    for (const [i, r] of answers.entries()) if (r) fine(await u.c.rpc("save_answer", { p_attempt: a, p_question: qs[i], p_response: r }));
    return a;
  };
  const mark = (u: User, a: string, marks: unknown) => u.c.rpc("mark_attempt", { p_attempt: a, p_marks: marks });
  beforeAll(async () => {
    qs = [await save({ skill: "word", type: "mcq", options: ["a", "b"], answer: "1" }), await save({ skill: "sentence", type: "text", answer: "is equal to | equals" }), await save({ skill: "paragraph", type: "open", answer: "SECRET MODEL" }), await save({ skill: "math" })];
    id = ok(await saveTest({}, qs)) as string;
  });
  it("hides every answer until the test is handed in", async () => {
    attempt = await take(ann, ["1", "Equals.", "x".repeat(4000), "5"]);
    expect(ok(await ann.c.rpc("attempt_review", { p_attempt: attempt }))).toEqual([]);
    expect(ok(await ann.c.from("question_keys").select("*").in("question_id", qs))).toEqual([]);
    expect(ok(await ann.c.from("attempt_answers").select("is_correct, points").eq("attempt_id", attempt)).every((a) => a.is_correct === null && a.points === null)).toBe(true);
    fails(await mark(teacher, attempt, [{ question_id: qs[2], points: 1 }]), "NOT_ALLOWED"); // not handed in yet
  });
  it("marks set answers at once and leaves written ones to the teacher", async () => {
    fine(await ann.c.rpc("submit_attempt", { p_attempt: attempt }));
    const a = ok(await ann.c.from("attempts").select("score, max_score, marked_at").eq("id", attempt).single());
    expect(a).toEqual({ score: 6, max_score: 8, marked_at: null });
    const review = ok(await ann.c.rpc("attempt_review", { p_attempt: attempt })) as { answer: string }[];
    expect(review.map((k) => k.answer)).toContain("SECRET MODEL");
    expect(ok(await ann.c.rpc("skill_report", { p_test: id }))).toEqual([]); // counts once it is fully marked
    expect(ok(await teacher.c.rpc("class_report", { p_class: cls })).find((r: { student_id: string }) => r.student_id === ann.id)).toMatchObject({ tests_done: 1, test_avg: null });
  });
  it("lets only the right teacher mark, within the points", async () => {
    for (const u of [ann, bob, other]) fails(await mark(u, attempt, [{ question_id: qs[2], points: 1 }]), "NOT_ALLOWED");
    for (const m of [{ question_id: qs[2], points: 3 }, { question_id: qs[2], points: -1 }, { question_id: qs[2], points: "1" }, { question_id: qs[3], points: 1 }, { question_id: topic, points: 1 }]) fails(await mark(teacher, attempt, [m]), "BAD_SCORE");
    fine(await mark(teacher, attempt, [{ question_id: qs[2], points: 1.5, comment: "Good" }]));
    const a = ok(await ann.c.from("attempts").select("score, marked_at").eq("id", attempt).single());
    expect(a.score).toBe(7.5);
    expect(a.marked_at).not.toBeNull();
    expect(ok(await ann.c.from("attempt_answers").select("comment, points").eq("attempt_id", attempt).eq("question_id", qs[2]).single())).toEqual({ comment: "Good", points: 1.5 });
    expect((await ann.c.from("attempt_answers").update({ points: 2 }).eq("attempt_id", attempt)).error).not.toBeNull();
  });
  it("reports each skill apart, and only to those who may see it", async () => {
    const report = async (u: User, o = {}) => (ok(await u.c.rpc("skill_report", { p_test: id, ...o })) as { student_id: string; skill: string; points: number; max_points: number }[]).map((r) => [r.student_id, r.skill, r.points, r.max_points]).sort();
    const own = [["math", 2], ["paragraph", 1.5], ["sentence", 2], ["word", 2]].map(([s, p]) => [ann.id, s, p, 2]);
    expect(await report(ann)).toEqual(own);
    expect(await report(teacher, { p_class: cls })).toEqual(own);
    expect(await report(bob)).toEqual([]);
    expect(await report(other)).toEqual([]);
  });
  it("gives nothing for a blank written answer, without waiting", async () => {
    const a = await take(bob, ["0", "wrong", "  ", ""]);
    fine(await bob.c.rpc("submit_attempt", { p_attempt: a }));
    const r = ok(await bob.c.from("attempts").select("score, marked_at").eq("id", a).single());
    expect([r.score, r.marked_at === null]).toEqual([0, false]);
    fine(await mark(teacher, a, [{ question_id: qs[1], points: 2 }])); // the teacher accepts another wording
    expect(ok(await bob.c.from("attempts").select("score").eq("id", a).single()).score).toBe(2);
  });
  it("keeps results when a question later changes skill", async () => {
    fine(await teacher.c.from("questions").update({ skill: "word" }).eq("id", qs[3]));
    expect((ok(await ann.c.rpc("skill_report", { p_test: id })) as { skill: string }[]).map((r) => r.skill)).toContain("math");
  });
});

describe("questions from the originals", () => {
  const item = (key: string, o = {}) => ({ section_id: section, key, type: "open", skill: "math", prompt: `Original ${run}`, options: [], unit: "", answer: "", label: "Exercise 1", explanation: "", ...o });
  it("are added once, by staff, and close with their source", async () => {
    const add = (u: User, items: unknown[]) => u.c.rpc("add_source_questions", { p_lesson: lesson, p_label: "Grade 8", p_items: items });
    fails(await add(ann, [item("a")]), "NOT_ALLOWED");
    expect(ok(await add(teacher, [item("a"), item("b", { type: "numeric", answer: "5" })]))).toBe(2);
    expect((await add(other, [item("a")])).data).toBe(0);
    const q = ok(await teacher.c.from("questions").select("id, source_label, lesson_id").eq("section_id", section).eq("source_key", "b").single());
    expect(q).toMatchObject({ source_label: "Grade 8, Exercise 1", lesson_id: lesson });
    ok(await saveTest({}, [q.id]));
    sql(`update material_sections set published=false where id='${section}'`);
    fails(await saveTest({}, [q.id]), "SOURCE_CLOSED");
    fails(await add(teacher, [item("c")]), "SOURCE_CLOSED");
    ok(await saveTest({ published: false }, [q.id]));
    const p = { title_en: "S", title_vi: "S", grade: 8, class_id: cls, rubric: [{ en: "M", vi: "", max: 5 }], section_id: section, source_label: "Grade 8" };
    fails(await teacher.c.from("projects").insert({ ...p, published: true }), "SOURCE_CLOSED");
    fine(await teacher.c.from("projects").insert({ ...p, published: false }));
    sql(`update material_sections set published=true where id='${section}'`);
    fine(await teacher.c.from("projects").insert({ ...p, published: true }));
  });
});

describe("group projects", () => {
  let project: string, g1: string;
  const groups = (list: unknown, u = teacher) => u.c.rpc("save_groups", { p_project: project, p_groups: list });
  const send = (u: User, o = {}) => u.c.rpc("submit_project", { p_project: project, p_content: "Hi", p_link: null, p_files: [], ...o });
  const bucket = (u: User) => u.c.storage.from("project-files");
  const pdf = new Blob(["%PDF-1.4"], { type: "application/pdf" });
  it("belong to one class and its students", async () => {
    const row = { title_en: "G", title_vi: "G", grade: 8, rubric: [{ en: "Maths", vi: "", max: 6 }, { en: "English", vi: "", max: 4 }], team: true, published: true };
    expect((await teacher.c.from("projects").insert({ ...row, class_id: null })).error).not.toBeNull();
    project = ok(await teacher.c.from("projects").insert({ ...row, class_id: cls }).select("id").single()).id;
    fails(await groups([{ id: null, name: "A", members: [out.id] }]), "NOT_ALLOWED");
    fails(await groups([{ id: null, name: "A", members: [ann.id] }, { id: null, name: "B", members: [ann.id] }]), "NOT_ALLOWED");
    fails(await groups([], other), "NOT_ALLOWED");
    fails(await groups([], ann), "NOT_ALLOWED");
    fine(await groups([{ id: null, name: "A", members: [ann.id, bob.id] }]));
    g1 = ok(await teacher.c.from("project_groups").select("id").eq("project_id", project).single()).id;
  });
  it("show members only their own group", async () => {
    expect((ok(await ann.c.rpc("my_team", { p_project: project })) as { full_name: string }[]).map((m) => m.full_name)).toEqual(["ann", "bob"]);
    expect(ok(await cat.c.rpc("my_team", { p_project: project }))).toEqual([]);
    expect(ok(await cat.c.from("project_groups").select("id").eq("project_id", project))).toEqual([]);
    expect(ok(await ann.c.from("project_members").select("student_id").eq("project_id", project))).toEqual([{ student_id: ann.id }]);
    fails(await send(cat), "NOT_ALLOWED");
  });
  it("share one piece of work and its files", async () => {
    const path = `${project}/${ann.id}/a.pdf`;
    fine(await bucket(ann).upload(path, pdf));
    expect((await bucket(bob).createSignedUrl(path, 60)).error).not.toBeNull(); // not handed in yet
    fails(await send(bob, { p_files: [{ path, name: "a.pdf" }] }), "NOT_ALLOWED"); // someone else's upload
    fine(await send(ann, { p_files: [{ path, name: "a.pdf" }] }));
    fine(await bucket(bob).createSignedUrl(path, 60));
    for (const u of [cat, other]) expect((await bucket(u).createSignedUrl(path, 60)).error).not.toBeNull();
    const second = `${project}/${bob.id}/b.pdf`;
    fine(await bucket(bob).upload(second, pdf));
    fine(await send(bob, { p_content: "Better", p_files: [{ path, name: "a.pdf" }, { path: second, name: "b.pdf" }] }));
    const works = ok(await ann.c.from("submissions").select("content, files, student_id").eq("project_id", project));
    expect(works).toHaveLength(1);
    expect(works[0]).toMatchObject({ content: "Better", student_id: bob.id });
    expect(works[0].files).toHaveLength(2);
    expect(ok(await cat.c.from("submissions").select("id").eq("project_id", project))).toEqual([]);
    expect((await send(bob, { p_files: Array.from({ length: 6 }, () => ({ path: second, name: "b.pdf" })) })).error).not.toBeNull();
  });
  it("keep a group that has handed in", async () => {
    fails(await groups([]), "GROUP_IN_USE");
    fails(await groups([{ id: g1, name: "A", members: [ann.id] }]), "GROUP_IN_USE");
    fails(await teacher.c.from("projects").update({ team: false }).eq("id", project), "GROUP_IN_USE");
    fine(await groups([{ id: g1, name: "Team A", members: [ann.id, bob.id] }, { id: null, name: "B", members: [cat.id] }]));
    fine(await send(cat));
  });
  it("are graded once for the whole group", async () => {
    const sub = ok(await teacher.c.from("submissions").select("id").eq("group_id", g1).single()).id;
    fine(await teacher.c.rpc("grade_submission", { p_submission: sub, p_scores: [5, 4], p_feedback: "Well done" }));
    for (const u of [ann, bob]) {
      expect(ok(await u.c.rpc("student_work", { p_student: u.id }))).toMatchObject([{ score: 9, group_name: "Team A" }]);
      fails(await send(u), "NOT_ALLOWED");
    }
    fails(await groups([{ id: g1, name: "Team A", members: [ann.id, bob.id, cat.id] }]), "GROUP_IN_USE");
    const report = ok(await teacher.c.rpc("class_report", { p_class: cls })) as { full_name: string; projects_done: number; project_avg: number | null }[];
    expect(report.map((r) => [r.full_name, r.projects_done, r.project_avg])).toEqual([["ann", 1, 9], ["bob", 1, 9], ["cat", 1, null]]);
    expect(ok(await ann.c.rpc("student_work", { p_student: bob.id }))).toEqual([]);
    expect(ok(await other.c.rpc("student_work", { p_student: bob.id }))).toEqual([]);
  });
});
