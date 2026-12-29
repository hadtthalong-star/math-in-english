// Dashboards against the LOCAL Supabase stack: who may read them, and that the figures match the work done.
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { period, type Usage } from "../src/lib/usage";
import type { Overview } from "../src/lib/overview";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);
type User = { c: SupabaseClient; id: string };
const client = () => createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
async function user(name: string, role = "student"): Promise<User> {
  const c = client();
  const { data, error } = await c.auth.signUp({ email: `d-${name}.${run}@example.com`, password: "password-123", options: { data: { full_name: name, grade: 7 } } });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => { expect(r.error).toBeNull(); return r.data as NonNullable<D>; };
const fine = (r: { error: unknown }) => expect(r.error).toBeNull();
const fails = (r: { error: { message: string } | null }, msg = "") => { expect(r.error).not.toBeNull(); expect(r.error!.message).toContain(msg); };

let ann: User, bob: User, out: User, teacher: User, other: User, admin: User, cls: string, lesson: string, num: string, mcq: string, task: string, sheet: string, project: string;
const today = period(null, null, Date.now()).to;
const usage = async (u: User, from = today, to = today) => u.c.rpc("usage_report", { p_from: from, p_to: to });

beforeAll(async () => {
  [ann, bob, out, teacher, other, admin] = await Promise.all([user("ann"), user("bob"), user("out"), user("teacher", "teacher"), user("other", "teacher"), user("admin", "admin")]);
  const c = ok(await teacher.c.from("classes").insert({ name: `D ${run}`, grade: 7, school_year: "2026-2027", teacher_id: teacher.id, join_code: `D${run}`.toUpperCase() }).select("id, join_code").single());
  cls = c.id;
  for (const u of [ann, bob]) fine(await u.c.rpc("join_class", { p_code: c.join_code }));
  const topic = ok(await teacher.c.from("topics").select("id").eq("grade", 7).limit(1).single()).id;
  lesson = sql(`insert into lessons (topic_id, title_en, title_vi, content_en, position, published, created_by) values ('${topic}', 'D ${run}', 'Bài D', 'Text', 903, true, '${teacher.id}') returning id`);
  sql(`insert into vocabulary (lesson_id, term_en, meaning_vi, position) values ('${lesson}', 'ratio', 'tỉ số', 1), ('${lesson}', 'Ratio', 'tỉ lệ', 2), ('${lesson}', 'whole', 'toàn bộ', 3)`);
  const item = async (p: object) => ok(await teacher.c.rpc("save_lesson_item", { p_id: null, p_lesson: lesson, p: { prompt_vi: "", options: [], unit: "", hint_en: "", hint_vi: "", explanation_en: "", explanation_vi: "", notes: [], approved: true, ...p } })) as string;
  num = await item({ step: "words", type: "numeric", prompt_en: "2 + 3", answer: "5" });
  mcq = await item({ step: "sentences", type: "mcq", prompt_en: "Pick", options: ["yes", "no"], answer: "0", notes: ["", "wrong"] });
  task = ok(await teacher.c.rpc("assign_task", { p: { class_id: cls, kind: "lesson", lesson_id: lesson, step: "words", title: "T", note: "", due_at: null } })) as string;
  const d = ok(await teacher.c.from("teacher_docs").insert({ kind: "worksheet", title: "W", grade: 7, content: { intro: "", questions: [{ type: "numeric", prompt: "1/2 + 1/4", options: [], unit: "", answer: "3/4", explanation: "" }] } }).select("id, updated_at").single());
  fine(await teacher.c.rpc("approve_sheet", { p_doc: d.id, p_seen: d.updated_at }));
  sheet = ok(await teacher.c.rpc("assign_task", { p: { class_id: cls, kind: "worksheet", doc_id: d.id, title: "W", note: "", due_at: null } })) as string;
  // Ann: one right answer, one wrong then right, one wrong worksheet, one project. Bob: wrong only.
  const answer = async (u: User, id: string, response: string) => fine(await u.c.rpc("check_item", { p_item: id, p_response: response }));
  await answer(ann, num, "5"); await answer(ann, mcq, "1"); await answer(ann, mcq, "0"); await answer(bob, mcq, "1"); await answer(bob, num, "6");
  fine(await ann.c.rpc("finish_step", { p_lesson: lesson, p_step: "words" }));
  fine(await ann.c.rpc("submit_task", { p_assignment: sheet, p_responses: { 0: "2/6" } }));
  project = ok(await teacher.c.from("projects").insert({ title_en: "P", title_vi: "P", grade: 7, class_id: cls, published: true, rubric: [{ en: "a", vi: "a", max: 10 }] }).select("id").single()).id;
  fine(await ann.c.rpc("submit_project", { p_project: project, p_content: "Hi", p_link: null, p_files: [] }));
}, 30000);
afterAll(() => { sql(`delete from lessons where id='${lesson}'`); });

describe("who may read the dashboards", () => {
  it("a student sees only their own overview", async () => {
    ok(await ann.c.rpc("student_overview", { p_student: ann.id }));
    for (const u of [bob, out, other]) fails(await u.c.rpc("student_overview", { p_student: ann.id }), "NOT_ALLOWED");
    for (const u of [teacher, admin]) ok(await u.c.rpc("student_overview", { p_student: ann.id }));
  });
  it("class figures are for the class's teacher and the administrator", async () => {
    for (const f of ["class_progress", "class_work", "common_mistakes"]) {
      for (const u of [ann, out, other]) expect(ok(await u.c.rpc(f, { p_class: cls })), f).toEqual([]);
      for (const u of [teacher, admin]) expect((ok(await u.c.rpc(f, { p_class: cls })) as unknown[]).length, f).toBeGreaterThan(0);
    }
  });
  it("the school report is for administrators, and visitors get nothing", async () => {
    for (const u of [ann, teacher]) fails(await usage(u), "NOT_ALLOWED");
    const anon = client();
    for (const [f, p] of [["usage_report", { p_from: today, p_to: today }], ["student_overview", { p_student: ann.id }], ["class_progress", { p_class: cls }], ["class_work", { p_class: cls }], ["common_mistakes", { p_class: cls }]] as const) fails(await anon.rpc(f, p));
    fails(await admin.c.schema("private" as "public").from("activity").select());
  });
});

describe("figures", () => {
  it("student: steps, words once each, levels from the latest answers", async () => {
    const o = ok(await ann.c.rpc("student_overview", { p_student: ann.id })) as Overview;
    expect(o.lessons.find((l) => l.id === lesson)).toMatchObject({ done: 1, completed: false, best: null });
    expect(o.words).toMatchObject({ learned: 2, lessons: 1 });
    expect(o.levels).toEqual([{ level: "word", right: 1, total: 1 }, { level: "sentence", right: 1, total: 1 }, { level: "paragraph", right: 0, total: 0 }]);
  });
  it("teacher: each student's work, what was set, and the mistakes", async () => {
    const p = ok(await teacher.c.rpc("class_progress", { p_class: cls })) as { student_id: string }[];
    expect(p.find((x) => x.student_id === ann.id)).toMatchObject({ steps: 1, answered: 2, correct: 2, tasks_done: 2 });
    expect(p.find((x) => x.student_id === bob.id)).toMatchObject({ steps: 0, answered: 2, correct: 0, tasks_done: 0 });
    const w = ok(await teacher.c.rpc("class_work", { p_class: cls })) as { id: string }[];
    expect(w).toHaveLength(3);
    for (const id of [task, sheet]) expect(w.find((x) => x.id === id)).toMatchObject({ done: 1, total: 2, waiting: 0 });
    expect(w.find((x) => x.id === project)).toMatchObject({ kind: "project", done: 1, total: 2, waiting: 1 });
    const m = ok(await teacher.c.rpc("common_mistakes", { p_class: cls })) as { prompt: string }[];
    expect(m).toHaveLength(3);
    expect(m[0]).toMatchObject({ source: "lesson", ref: lesson, prompt: "Pick", answer: "0", response: "1", wrong: 2, tried: 2, response_count: 2 });
    expect(m.find((x) => x.prompt === "2 + 3")).toMatchObject({ wrong: 1, tried: 2, response: "6" });
    expect(m.find((x) => x.prompt === "1/2 + 1/4")).toMatchObject({ source: "sheet", ref: sheet, response: "2/6", answer: "3/4", wrong: 1, tried: 1 });
  });
  it("administrator: counts of the chosen days only", async () => {
    const u = ok(await usage(admin)) as Usage;
    expect(u.classes.find((c) => c.id === cls)).toMatchObject({ students: 2, active: 2, steps: 1, answers: 5, handed_in: 2, test_avg: null });
    expect(u.teachers.find((t) => t.id === teacher.id)).toMatchObject({ classes: 1, students: 2, tasks: 2, projects: 1, sheets: 1, marked: 0 });
    expect(u.students.find((s) => s.id === ann.id)).toMatchObject({ days: 1, steps: 1, answers: 3, worksheets: 1, projects: 1 });
    expect(JSON.stringify(u.students)).not.toContain("@example.com");
    expect(u.timeline).toHaveLength(1);
    expect(u.timeline[0].students).toBe(u.totals.active_students);
    const old = ok(await usage(admin, "2025-01-01", "2025-12-31")) as Usage;
    expect(old.unit).toBe("month");
    expect(old.timeline).toHaveLength(12);
    expect(old.totals.answers).toBe(0);
    expect(old.classes.find((c) => c.id === cls)).toMatchObject({ students: 2, active: 0, last_at: null });
    fails(await usage(admin, "2026-02-01", "2026-01-01"), "BAD_PERIOD");
  });
});
