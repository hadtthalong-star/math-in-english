// Teacher Zone against the LOCAL Supabase stack, with a stand-in for the Claude API.
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { convertSheet, draftPart, draftPlan, draftSheet } from "../src/lib/teach/ai";
import { template } from "../src/lib/teach/plan";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const WISH = { sheet: "classwork", count: 5, maths: "mixed", english: "easy", levels: ["sentence"], lang: "en", types: ["numeric"], goals: [], request: "" } as Parameters<typeof draftSheet>[1];
const run = Date.now().toString(36);
type User = { c: SupabaseClient; id: string };
async function user(name: string, role = "student"): Promise<User> {
  const c = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `z-${name}.${run}@example.com`, password: "password-123", options: { data: { full_name: name, grade: 7 } } });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => { expect(r.error).toBeNull(); return r.data as NonNullable<D>; };
const fails = (r: { error: { message: string } | null }, msg = "") => { expect(r.error).not.toBeNull(); expect(r.error!.message).toContain(msg); };

let ann: User, bob: User, teacher: User, other: User, admin: User, cls: string, lesson: string, source: string, sheet: string;
const questions = [
  { type: "numeric", prompt: "1/2 + 1/4", options: [], unit: "", answer: "3/4", explanation: "add" },
  { type: "mcq", prompt: "pick", options: ["a", "b"], unit: "", answer: "1", explanation: "" },
  { type: "open", prompt: "why", options: [], unit: "", answer: "model", explanation: "" },
];
const doc = (u: User, o = {}) => u.c.from("teacher_docs").insert({ kind: "worksheet", title: "W", grade: 7, content: { intro: "Hi", questions }, ...o }).select("id").single();
/** What the teacher does with "Save and approve". */
const approve = async (u: User, id: string) => u.c.rpc("approve_sheet", { p_doc: id, p_seen: ok(await teacher.c.from("teacher_docs").select("updated_at").eq("id", id).single()).updated_at });
const approved = async (o = {}) => { const id = ok(await doc(teacher, o)).id; ok(await approve(teacher, id)); return id; };
const assign = (u: User, o: object) => u.c.rpc("assign_task", { p: { class_id: cls, ...o } });
const section = (published: boolean) => sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, lesson_title, title, at_from, at_to, blocks, status, published) values ('${source}', ${published ? 1 : 2}, 7, 'worksheet', 1, 1, 'L', 'W', '1', '2', '[]', 'approved', ${published}) returning id`);

beforeAll(async () => {
  [ann, bob, teacher, other, admin] = await Promise.all([user("ann"), user("bob"), user("teacher", "teacher"), user("other", "teacher"), user("admin", "admin")]);
  cls = ok(await teacher.c.from("classes").insert({ name: "7Z", grade: 7, school_year: "2026-2027", teacher_id: teacher.id, join_code: `Z${run.slice(-5).toUpperCase()}` }).select("id").single()).id;
  sql(`insert into enrollments (class_id, student_id) values ('${cls}', '${ann.id}')`);
  const topic = ok(await teacher.c.from("topics").select("id").eq("grade", 7).limit(1).single()).id;
  lesson = sql(`insert into lessons (topic_id, title_en, title_vi, content_en, position, published, created_by) values ('${topic}', 'Z ${run}', 'Z', 'Text', 901, true, '${teacher.id}') returning id`);
  sheet = ok(await doc(teacher)).id;
});
afterAll(() => { sql(`delete from lessons where id='${lesson}'`); if (source) sql(`delete from material_sources where id='${source}'`); });

describe("own copies, favourites and phrases", () => {
  it("belong to one teacher", async () => {
    expect(ok(await other.c.from("teacher_docs").select().eq("id", sheet))).toEqual([]);
    expect(ok(await other.c.from("teacher_docs").update({ title: "x" }).eq("id", sheet).select())).toEqual([]);
    expect(ok(await ann.c.from("teacher_docs").select())).toEqual([]);
    fails(await doc(ann));
    fails(await teacher.c.from("teacher_docs").update({ owner_id: other.id }).eq("id", sheet));
    fails(await teacher.c.from("teacher_docs").update({ copied: false }).eq("id", sheet));
    expect(ok(await admin.c.from("teacher_docs").select("id").eq("id", sheet))).toHaveLength(1);
  });
  it("favourites are private and link only inside Teacher Zone", async () => {
    const f = { kind: "doc", ref: sheet, title: "W", detail: "", href: `/teacher/docs/${sheet}` };
    ok(await teacher.c.from("favourites").insert(f).select());
    fails(await teacher.c.from("favourites").insert({ ...f, ref: "2", href: "https://evil.example" }));
    fails(await teacher.c.from("favourites").insert({ ...f, ref: "3", href: "//evil.example" }));
    fails(await ann.c.from("favourites").insert(f));
    expect(ok(await other.c.from("favourites").select())).toEqual([]);
    expect(ok(await admin.c.from("favourites").select())).toEqual([]);
  });
  it("shared phrases can be read by teachers, changed by nobody but an owner", async () => {
    const shared = ok(await teacher.c.from("phrases").select("id").is("owner_id", null));
    expect(shared.length).toBeGreaterThan(20);
    expect(ok(await teacher.c.from("phrases").update({ text_en: "x" }).eq("id", shared[0].id).select())).toEqual([]);
    const own = ok(await teacher.c.from("phrases").insert({ category: "assign", text_en: "Go!", text_vi: "" }).select("id").single()).id;
    expect(ok(await other.c.from("phrases").select().eq("id", own))).toEqual([]);
    expect(ok(await ann.c.from("phrases").select())).toEqual([]);
  });
});

describe("tasks", () => {
  let task: string;
  it("are set only for one's own class, and only with worksheets or open lessons", async () => {
    fails(await assign(other, { lesson_id: lesson }), "NOT_ALLOWED");
    fails(await assign(ann, { lesson_id: lesson }), "NOT_ALLOWED");
    const foreign = ok(await doc(other)).id;
    fails(await assign(teacher, { doc_id: foreign }), "NOT_ALLOWED");
    const plan = ok(await doc(teacher, { kind: "lesson_plan", content: { parts: [] } })).id;
    fails(await assign(teacher, { doc_id: plan }), "NOT_ALLOWED");
    const none = ok(await doc(teacher, { content: { intro: "", questions: [] } })).id;
    fails(await assign(teacher, { doc_id: none }), "TEST_EMPTY");
    fails(await assign(teacher, { lesson_id: lesson, step: "words" }), "STEP_EMPTY");
    sql(`update lessons set published=false where id='${lesson}'`);
    fails(await assign(teacher, { lesson_id: lesson }), "LESSON_CLOSED");
    sql(`update lessons set published=true where id='${lesson}'`);
    fails(await teacher.c.from("assignments").insert({ class_id: cls, kind: "lesson", title: "x", lesson_id: lesson }));
  });
  it("cannot pass on a copy of material that is not published", async () => {
    source = sql(`insert into material_sources (file_name, title, grade, sha256, size_bytes, kind, uploaded_by, status, rights) values ('z', 'z', 7, '${randomBytes(32).toString("hex")}', 1, 'docx', '${teacher.id}', 'ready', 'permitted') returning id`);
    const [live, closed] = [section(true), section(false)];
    fails(await doc(teacher, { section_id: closed }));
    fails(await assign(teacher, { doc_id: ok(await doc(teacher, { section_id: closed, copied: true })).id }), "SOURCE_CLOSED");
    fails(await assign(teacher, { doc_id: ok(await doc(teacher, { copied: true })).id }), "SOURCE_CLOSED");
    ok(await assign(teacher, { doc_id: await approved({ section_id: live, copied: true }) }));
    // Single exercises picked from a worksheet follow the same rule.
    const from = (s: string) => ({ content: { intro: "", questions: [{ ...questions[0], origin: "source", section: s }] } });
    fails(await assign(teacher, { doc_id: await approved(from(closed)) }), "SOURCE_CLOSED");
    ok(await assign(teacher, { doc_id: await approved(from(live)) }));
  });
  it("need the teacher's approval, which any change takes away", async () => {
    const id = ok(await doc(teacher)).id, now = async () => ok(await teacher.c.from("teacher_docs").select("updated_at, approved_at").eq("id", id).single());
    fails(await assign(teacher, { doc_id: id }), "NOT_REVIEWED");
    fails(await teacher.c.from("teacher_docs").update({ approved_at: "2026-01-01" }).eq("id", id));
    fails(await teacher.c.from("teacher_docs").insert({ kind: "worksheet", title: "W", grade: 7, content: {}, approved_at: "2026-01-01" }));
    fails(await teacher.c.rpc("approve_sheet", { p_doc: id, p_seen: "2026-01-01T00:00:00Z" }), "DOC_CHANGED");
    for (const u of [other, ann]) fails(await approve(u, id), "NOT_ALLOWED");
    ok(await approve(teacher, id));
    expect((await now()).approved_at).not.toBeNull();
    ok(await teacher.c.from("teacher_docs").update({ title: "New" }).eq("id", id).select());
    expect((await now()).approved_at).toBeNull();
    const ai = (q: object) => teacher.c.from("teacher_docs").update({ content: { intro: "", questions: [questions[0], { ...questions[1], ...q }] } }).eq("id", id).select();
    for (const q of [{ origin: "ai" }, { origin: "translated", checked: false }, { origin: "source", ai: ["answer"] }]) { ok(await ai(q)); fails(await approve(teacher, id), "NOT_CHECKED"); }
    ok(await ai({ origin: "ai", checked: true }));
    ok(await approve(teacher, id));
  });
  it("show Vietnamese and pictures only where they belong", async () => {
    const path = `sheets/${teacher.id}/${randomUUID()}.png`, file = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    ok(await teacher.c.storage.from("sheets").upload(path, file));
    fails(await teacher.c.storage.from("sheets").upload(`sheets/${other.id}/${randomUUID()}.png`, file));
    fails(await ann.c.storage.from("sheets").upload(`sheets/${ann.id}/${randomUUID()}.png`, file));
    for (const u of [ann, other]) fails(await u.c.storage.from("sheets").download(path));
    const q = { ...questions[0], prompt: `Q\n[[image:${path}|9|9|]]`, prompt_vi: "Tiếng Việt" };
    for (const lang of ["en", "bilingual"]) {
      const id = ok(await assign(teacher, { doc_id: await approved({ content: { intro: "", lang, questions: [q] } }) })) as string;
      expect(ok(await ann.c.from("assignments").select("content").eq("id", id).single()).content.questions[0].prompt_vi).toBe(lang === "en" ? undefined : "Tiếng Việt");
    }
    ok(await ann.c.storage.from("sheets").download(path));
    for (const u of [bob, other]) fails(await u.c.storage.from("sheets").download(path));
    await teacher.c.storage.from("sheets").remove([path]);
    ok(await ann.c.storage.from("sheets").download(path));
  });
  it("reach the class without answers", async () => {
    ok(await approve(teacher, sheet));
    task = ok(await assign(teacher, { doc_id: sheet, note: "Do it", due_at: "2020-01-01T00:00:00Z" })) as string;
    const seen = ok(await ann.c.from("assignments").select().eq("id", task).single());
    expect(JSON.stringify(seen)).not.toMatch(/3\/4|model|"add"|answer/);
    expect(seen.content.questions).toHaveLength(3);
    for (const u of [ann, teacher]) expect((await u.c.from("assignment_keys").select()).error).not.toBeNull();
    expect(ok(await bob.c.from("assignments").select().eq("id", task))).toEqual([]);
    expect((ok(await ann.c.rpc("my_tasks")) as { id: string }[]).map((x) => x.id)).toContain(task);
    expect(ok(await bob.c.rpc("my_tasks"))).toEqual([]);
    expect(ok(await other.c.rpc("task_report", { p_assignments: [task] }))).toEqual([]);
  });
  it("are marked once, from the version that was set", async () => {
    ok(await teacher.c.from("teacher_docs").update({ content: { intro: "", questions: [] } }).eq("id", sheet).select());
    const send = (u: User, r: object) => u.c.rpc("submit_task", { p_assignment: task, p_responses: r });
    fails(await send(bob, { 0: "1" }), "NOT_ALLOWED");
    fails(await send(teacher, { 0: "1" }), "NOT_ALLOWED");
    fails(await send(ann, {}), "EMPTY_ANSWER");
    ok({ data: 1, error: (await send(ann, { 0: "0,75", 1: "0", 2: "because" })).error });
    ok({ data: 1, error: (await send(ann, { 0: "0,75", 1: "1", 2: "again" })).error });
    const w = ok(await ann.c.from("assignment_work").select().eq("assignment_id", task).single());
    expect([w.score, w.max_score]).toEqual([1, 2]);
    expect(w.results.map((r: { correct: boolean | null }) => r.correct)).toEqual([true, false, null]);
    expect(w.results[0]).toMatchObject({ answer: "3/4", explanation: "add" });
    fails(await ann.c.from("assignment_work").insert({ assignment_id: task, student_id: ann.id, results: [], score: 9, max_score: 9 }));
  });
  it("take a comment from the class teacher, who can reopen them", async () => {
    const at = (u: User) => u.c.from("assignment_work").update({ feedback: "Good" }).eq("assignment_id", task).select("student_id");
    expect(ok(await at(ann))).toEqual([]);
    expect(ok(await at(other))).toEqual([]);
    expect(ok(await at(teacher))).toHaveLength(1);
    fails(await teacher.c.from("assignment_work").update({ score: 2 }).eq("assignment_id", task));
    expect((ok(await ann.c.rpc("my_tasks")) as { id: string; feedback: string; done_at: string }[]).find((x) => x.id === task)).toMatchObject({ feedback: "Good", done_at: expect.any(String) });
    expect(ok(await ann.c.from("assignment_work").delete().eq("assignment_id", task).select())).toEqual([]);
    expect(ok(await teacher.c.from("assignment_work").delete().eq("assignment_id", task).select())).toHaveLength(1);
  });
  it("on a lesson finish when the lesson does", async () => {
    const id = ok(await assign(teacher, { lesson_id: lesson, step: "paragraph" })) as string;
    const done = async () => (ok(await teacher.c.rpc("task_report", { p_assignments: [id] })) as { done_at: string | null }[]).map((x) => !!x.done_at);
    expect(await done()).toEqual([false]);
    expect((await ann.c.rpc("finish_step", { p_lesson: lesson, p_step: "paragraph" })).error).toBeNull();
    expect(await done()).toEqual([true]);
  });
});

describe("teaching record", () => {
  it("is the teacher's own; the administrator may read it", async () => {
    const row = { title: "P", grade: 7, class_id: cls, steps: [{ key: "launch", done: false }] };
    const id = ok(await teacher.c.from("teach_log").insert(row).select("id").single()).id;
    fails(await other.c.from("teach_log").insert(row));
    fails(await ann.c.from("teach_log").insert({ ...row, class_id: null }));
    expect(ok(await other.c.from("teach_log").select().eq("id", id))).toEqual([]);
    expect(ok(await admin.c.from("teach_log").select().eq("id", id))).toHaveLength(1);
    expect(ok(await teacher.c.from("teach_log").update({ notes: "n", finished_at: new Date().toISOString() }).eq("id", id).select())).toHaveLength(1);
    fails(await teacher.c.from("teach_log").update({ teacher_id: other.id }).eq("id", id));
  });
});

describe("AI drafts (stand-in service)", () => {
  let server: Server, reply: unknown, asked = "";
  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d)).on("end", () => {
        asked = body;
        res.writeHead(200, { "content-type": "text/event-stream" });
        const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
        send("message_start", { message: { id: "m", type: "message", role: "assistant", model: "stand-in", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
        send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
        send("content_block_delta", { index: 0, delta: { type: "text_delta", text: JSON.stringify(reply) } });
        send("content_block_stop", { index: 0 });
        send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
        send("message_stop", {});
        res.end();
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    process.env.ANTHROPIC_API_KEY = "test";
  });
  afterAll(() => { server.close(); delete process.env.ANTHROPIC_BASE_URL; delete process.env.ANTHROPIC_API_KEY; });
  const piece = (text: string) => [{ text, rows: [] }];

  it("always come back in the original structure", async () => {
    const keys = template("lesson_plan").map((p) => p.key);
    reply = { title: "Plan", parts: [...keys.filter((k) => k !== "home").map((key) => ({ key, title: "changed", pieces: piece(`text ${key}`) })), { key: "activity1", title: "Activity 1. Look", pieces: piece("look") }, { key: "invented", title: "x", pieces: piece("x") }].reverse() };
    const d = await draftPlan("lesson_plan", { grade: 7, title: "L" }, "short", 90, [{ kind: "objective", text: "ORIGINAL" }]);
    expect(d.parts.map((p) => p.key)).toEqual([...keys.slice(0, 10), "activity1", ...keys.slice(10)]);
    expect(d.parts[0].title).toBe("1. Lesson Rationale");
    expect(d.parts.find((p) => p.key === "home")!.pieces).toEqual([{ text: "" }]);
    expect(asked).toContain("ORIGINAL");
    reply = { title: "Plan", parts: [] };
    await expect(draftPlan("lesson_plan", { grade: 7, title: "L" }, "", 90, [])).rejects.toThrow("AI_FAILED");
  });
  it("square off uneven tables", async () => {
    reply = { pieces: [{ text: "", rows: [["a", "b"], ["1"]] }] };
    expect(await draftPart({ title: "L", grade: 7 }, { title: "P", text: "old" }, "shorter", "")).toEqual([{ rows: [["a", "b"], ["1", ""]] }]);
  });
  it("leave the answer empty where it could not be marked", async () => {
    const q = { type: "numeric", prompt: "Q", prompt_vi: "", options_vi: [], based_on: "", options: [], unit: "", answer: "5", explanation: "" };
    reply = { intro: "", questions: [q, { ...q, answer: "about five" }, { ...q, type: "mcq", options: ["a", "b"], answer: "7" }] };
    expect((await draftSheet({ grade: 7, title: "L" }, WISH, [])).questions).toEqual([expect.objectContaining({ type: "numeric", answer: "5", origin: "ai", checked: false }), expect.objectContaining({ type: "open", answer: "" }), expect.objectContaining({ type: "open", answer: "", prompt: "Q\nA. a\nB. b" })]);
  });
  it("convert a worksheet with its pictures and report what was left out", async () => {
    const token = "[[image:sheets/u/a.png|10|10|]]";
    const q = { type: "numeric", prompt: "Work out $2.5 + 1$.\n[[PIC1]]", prompt_vi: "Tính $2,5 + 1$.\n[[PIC1]]", options: [], options_vi: [], unit: "", answer: "3.5", explanation: "", answer_given: false, picture: true };
    reply = { title: "Sums", intro: "Work alone.", questions: [q, { ...q, prompt: "Find x.", prompt_vi: "Tìm x.", answer: "7", answer_given: true, picture: false }] };
    const d = await convertSheet({ text: `Bài 1. Tính $2,5 + 1$.\n${token}\nBài 2. Tìm x.\nBài 3. Chứng minh tam giác ABC cân.`, pictures: [{ token, data: "QUJD", mime: "image/png" }] }, { grade: 7, lesson: "L", english: "easy", request: "" }, [{ en: "sum", vi: "tổng" }]);
    expect(d.questions[0]).toMatchObject({ origin: "translated", ai: ["answer", "explanation"], picture: true, prompt: `Work out $2.5 + 1$.\n${token}`, prompt_vi: `Tính $2,5 + 1$.\n${token}` });
    expect(d.questions[1].ai).toEqual([]);
    expect(d.missing).toEqual(["Bài 3. Chứng minh tam giác ABC cân."]);
    expect(asked).not.toContain("sheets/u");
    expect(asked).toContain("QUJD");
  });
});
