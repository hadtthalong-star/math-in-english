// Interactive lessons against the LOCAL Supabase stack, with a stand-in for the Claude API.
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { classify } from "../src/lib/import/classify";
import { readDocx } from "../src/lib/import/docx";
import { readingQuestions, suggestItems, translateLines } from "../src/lib/lesson/ai";
import { generate } from "../src/lib/lesson/generate";
import { makeDocx } from "./make-docx";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);
type User = { c: SupabaseClient; id: string };
async function user(name: string, role = "student"): Promise<User> {
  const c = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `l-${name}.${run}@example.com`, password: "password-123", options: { data: { full_name: name, grade: 7 } } });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => { expect(r.error).toBeNull(); return r.data as NonNullable<D>; };
const fails = (r: { error: { message: string } | null }, msg: string) => expect(r.error?.message).toContain(msg);

let ann: User, bob: User, teacher: User, other: User, lesson: string;
const item = (o = {}) => ({ step: "practice", type: "numeric", prompt_en: "Q", prompt_vi: "", options: [], notes: [], answer: "7/2", unit: "", hint_en: "", hint_vi: "", explanation_en: "because", explanation_vi: "", ...o });
const save = (u: User, p: object, id: string | null = null) => u.c.rpc("save_lesson_item", { p_id: id, p_lesson: lesson, p });
const check = (u: User, id: string, response: string, o = {}) => u.c.rpc("check_item", { p_item: id, p_response: response, ...o });
const outline = async (u: User) => ok(await u.c.rpc("lesson_outline", { p_lessons: [lesson] }))[0];

beforeAll(async () => {
  [ann, bob, teacher, other] = await Promise.all([user("ann"), user("bob"), user("teacher", "teacher"), user("other", "teacher")]);
  const topic = ok(await teacher.c.from("topics").select("id").eq("grade", 7).limit(1).single()).id;
  lesson = sql(`insert into lessons (topic_id, title_en, title_vi, content_en, position, published, created_by) values ('${topic}', 'L ${run}', 'L', 'Text', 900, true, '${teacher.id}') returning id`);
});
afterAll(() => { sql(`delete from lessons where id='${lesson}'; delete from pronunciations where term='l-${run}'`); });

describe("activities", () => {
  let num: string, mcq: string, open: string;
  it("are written by the lesson's owner, with answers that fit", async () => {
    num = ok(await save(teacher, item())) as string;
    mcq = ok(await save(teacher, item({ step: "words", type: "mcq", options: ["a", "b"], notes: ["a = x", ""], answer: "1" }))) as string;
    open = ok(await save(teacher, item({ type: "open", answer: "Because 3 > 2" }))) as string;
    fails(await save(teacher, item({ type: "mcq", options: ["a"], answer: "0" })), "BAD_ANSWER");
    fails(await save(teacher, item({ answer: "seven" })), "BAD_ANSWER");
    expect((await save(other, item())).error).not.toBeNull();
    expect((await save(ann, item())).error).not.toBeNull();
    expect(ok(await other.c.from("lesson_items").update({ approved: false }).eq("id", num).select())).toEqual([]);
  });
  it("reach students only once approved, and never with their keys", async () => {
    const draft = [{ source_key: "ex9", step: "practice", type: "numeric", prompt_en: "draft", answer: "1", position: 1 }];
    expect(ok(await teacher.c.rpc("add_lesson_items", { p_lesson: lesson, p_items: draft }))).toBe(1);
    expect(ok(await ann.c.from("lesson_items").select("id").eq("lesson_id", lesson))).toHaveLength(3);
    expect(ok(await ann.c.from("lesson_item_keys").select("*"))).toEqual([]);
    const id = ok(await teacher.c.from("lesson_items").select("id").eq("source_key", "ex9").eq("lesson_id", lesson).single()).id;
    fails(await check(ann, id, "1"), "NOT_ALLOWED");
    // Building again refreshes the draft; after approval it is left alone.
    ok(await teacher.c.rpc("add_lesson_items", { p_lesson: lesson, p_items: [{ ...draft[0], prompt_en: "draft 2" }] }));
    ok(await teacher.c.from("lesson_items").update({ approved: true }).eq("id", id).select());
    expect(ok(await teacher.c.rpc("add_lesson_items", { p_lesson: lesson, p_items: [{ ...draft[0], prompt_en: "draft 3" }] })) as unknown).toBe(0);
    expect(ok(await teacher.c.from("lesson_items").select("prompt_en").eq("id", id).single()).prompt_en).toBe("draft 2");
    ok(await teacher.c.from("lesson_items").delete().eq("id", id).select());
  });
  it("explain a wrong answer without giving the right one away", async () => {
    fails(await check(ann, num, "", { p_reveal: true }), "TRY_FIRST");
    fails(await check(ann, num, " "), "EMPTY_ANSWER");
    expect(ok(await check(ann, num, "-3,5"))).toEqual({ correct: false, step_done: false, mistake: "sign", note: null });
    expect(ok(await check(ann, num, "2/7"))).toMatchObject({ mistake: "reciprocal" });
    expect(ok(await check(ann, num, "35"))).toMatchObject({ mistake: "place" });
    expect(ok(await check(ann, num, "abc"))).toMatchObject({ mistake: "not_number" });
    expect(ok(await check(ann, mcq, "0"))).toEqual({ correct: false, step_done: false, mistake: null, note: "a = x" });
    expect(ok(await check(ann, num, "", { p_reveal: true }))).toMatchObject({ answer: "7/2", explanation_en: "because" });
    for (const v of ["3,5", "x = 3 1/2", "7/2 m", "$3.50"]) expect(ok(await check(ann, num, v)), v).toMatchObject({ correct: true });
  });
  it("let the student compare an open answer, and finish the step", async () => {
    expect(ok(await check(ann, open, "3 is more"))).toMatchObject({ correct: null, answer: "Because 3 > 2", step_done: true });
    expect(ok(await check(ann, open, "3 is more", { p_self: true }))).toMatchObject({ correct: true });
    expect((await outline(ann)).done).toEqual(["practice"]);
  });
  it("accept fair ways to write a number", () => {
    const n = (s: string) => sql(`select private.lesson_number('${s}')`);
    expect(["1 374", "4 3/4", "-1 1/2", "75%", "60°", "x=5", "12 km/h", "15 000 VND", "-0,5"].map((s) => Number(n(s)))).toEqual([1374, 4.75, -1.5, 75, 60, 5, 12, 15000, -0.5]);
    expect(["", "abc", "1/0", "1 2 3/4x"].map(n)).toEqual(["", "", "", ""]);
  });
});

describe("steps, tests and history", () => {
  it("cannot be claimed without doing them", async () => {
    fails(await ann.c.rpc("finish_step", { p_lesson: lesson, p_step: "test" }), "NOT_ALLOWED");
    fails(await bob.c.rpc("finish_step", { p_lesson: lesson, p_step: "practice" }), "NOT_ALLOWED");
    fails(await teacher.c.rpc("finish_step", { p_lesson: lesson, p_step: "words" }), "NOT_ALLOWED");
    for (const [t, row] of [["lesson_steps", { lesson_id: lesson, step: "test" }], ["lesson_answers", { lesson_id: lesson, response: "x" }], ["lesson_attempts", { lesson_id: lesson, item_ids: [], max_score: 1, score: 1 }]] as const)
      expect((await ann.c.from(t).insert(row)).error, t).not.toBeNull();
    expect(await outline(ann)).toMatchObject({ open: ["words", "paragraph", "practice", "test"] });
  });
  it("grade a lesson test on the server and complete the lesson at the end", async () => {
    const id = ok(await ann.c.rpc("start_lesson_test", { p_lesson: lesson })) as string;
    expect(ok(await ann.c.rpc("start_lesson_test", { p_lesson: lesson }))).toBe(id);
    const a = ok(await ann.c.from("lesson_attempts").select("*").eq("id", id).single());
    expect(a).toMatchObject({ max_score: 2, results: null });
    fails(await bob.c.rpc("submit_lesson_test", { p_attempt: id, p_responses: {} }), "NOT_ALLOWED");
    const mcq = a.item_ids[0], num = a.item_ids[1];
    expect((await ann.c.rpc("submit_lesson_test", { p_attempt: id, p_responses: { [mcq]: "1", [num]: "-7/2" } })).error).toBeNull();
    const done = ok(await ann.c.from("lesson_attempts").select("score, results").eq("id", id).single());
    expect(done.score).toBe(1);
    expect(done.results[1]).toMatchObject({ correct: false, mistake: "sign", answer: "7/2" });
    // Handing in twice changes nothing.
    ok({ data: 1, error: (await ann.c.rpc("submit_lesson_test", { p_attempt: id, p_responses: { [mcq]: "1", [num]: "7/2" } })).error });
    expect(ok(await ann.c.from("lesson_attempts").select("score").eq("id", id).single()).score).toBe(1);
    const complete = async () => ok(await ann.c.from("lesson_progress").select("lesson_id").eq("lesson_id", lesson)).length;
    expect(await complete()).toBe(0);
    for (const p_step of ["words", "paragraph"]) expect((await ann.c.rpc("finish_step", { p_lesson: lesson, p_step })).error).toBeNull();
    expect(await complete()).toBe(1);
  });
  it("stay between the student and their own teachers", async () => {
    ok(await ann.c.from("lesson_writing").insert({ lesson_id: lesson, ref: "1", content: "My solution" }).select());
    expect((await bob.c.from("lesson_writing").insert({ lesson_id: lesson, ref: "1", content: "x", student_id: ann.id })).error).not.toBeNull();
    const tables = ["lesson_answers", "lesson_attempts", "lesson_steps", "lesson_writing"];
    const count = async (u: User) => Promise.all(tables.map(async (t) => ok(await u.c.from(t).select("lesson_id").eq("student_id", ann.id)).length));
    for (const u of [bob, teacher, other]) expect(await count(u)).toEqual([0, 0, 0, 0]);
    expect(ok(await teacher.c.rpc("lesson_report", { p_student: ann.id }))).toEqual([]);
    const cls = ok(await teacher.c.from("classes").insert({ name: "7A", grade: 7, school_year: "2026-2027", teacher_id: teacher.id, join_code: `L${run}`.toUpperCase() }).select("join_code").single());
    ok({ data: 1, error: (await ann.c.rpc("join_class", { p_code: cls.join_code })).error });
    expect((await count(teacher)).every((n) => n > 0)).toBe(true);
    expect(await count(other)).toEqual([0, 0, 0, 0]);
    for (const u of [ann, teacher]) expect(ok(await u.c.rpc("lesson_report", { p_student: ann.id }))).toMatchObject([{ lesson_id: lesson, answered: 3, correct: 2, tests: 1, best: 5 }]);
  });
  it("keep pronunciation corrections and drafts of translations with staff", async () => {
    ok(await teacher.c.from("pronunciations").insert({ term: `l-${run}`, ipa: "/x/" }).select());
    expect(ok(await ann.c.from("pronunciations").select("ipa").eq("term", `l-${run}`))).toHaveLength(1);
    expect((await ann.c.from("pronunciations").insert({ term: "zz", ipa: "/x/" })).error).not.toBeNull();
    const anon = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    for (const t of ["lesson_items", "lesson_item_keys", "lesson_answers", "lesson_writing", "pronunciations", "section_translations"]) expect((await anon.from(t).select("*")).error, t).not.toBeNull();
    expect((await anon.rpc("lesson_outline", { p_lessons: [lesson] })).error).not.toBeNull();
  });
  it("hide with the lesson, but a finished test keeps its questions", async () => {
    const { item_ids } = ok(await ann.c.from("lesson_attempts").select("item_ids").eq("lesson_id", lesson).single());
    sql(`update lesson_items set approved=false where lesson_id='${lesson}'`);
    expect(ok(await bob.c.from("lesson_items").select("id").eq("lesson_id", lesson))).toEqual([]);
    expect(ok(await ann.c.from("lesson_items").select("id").in("id", item_ids))).toHaveLength(2);
    sql(`update lesson_items set approved=true where lesson_id='${lesson}'; update lessons set published=false where id='${lesson}'`);
    expect(ok(await bob.c.from("lesson_items").select("id").eq("lesson_id", lesson))).toEqual([]);
    expect(ok(await bob.c.rpc("lesson_outline", { p_lessons: [lesson] }))).toEqual([]);
    fails(await bob.c.rpc("start_lesson_test", { p_lesson: lesson }), "NOT_ALLOWED");
  });
});

describe("activities built from a file", () => {
  it("fit the database checks", async () => {
    const secs = classify(readDocx(makeDocx(run))).sections.map((s) => ({ ...s, id: null as unknown as string, fixes: {} }));
    const own = secs.filter((s) => s.lesson_no === 1);
    const items = generate({ no: 1, title: own[0].lesson_title }, own, secs.filter((s) => s.kind === "answer_key"));
    expect(ok(await teacher.c.rpc("add_lesson_items", { p_lesson: lesson, p_items: items }))).toBe(items.length);
  });
});

describe("AI suggestions", () => {
  let server: Server, reply: unknown, asked: { messages: { content: { text: string }[] }[] };
  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", () => {
        asked = JSON.parse(body);
        res.writeHead(200, { "content-type": "text/event-stream" });
        const send = (type: string, o: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`);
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

  it("keep only what was asked for", async () => {
    const s = { answer: "", hint_en: "h", hint_vi: "g", explanation_en: "e", explanation_vi: "g", prompt_vi: "v" };
    reply = { items: [{ id: "a", ...s }, { id: "stranger", ...s }] };
    expect([...(await suggestItems("L", [{ id: "a", type: "open", question: "Q", options: [], answer: "", explanation: "" }])).keys()]).toEqual(["a"]);
    expect(asked.messages[0].content[0].text).toContain('"question":"Q"');
    reply = { lines: [{ at: "1", vi: " Xin chào " }, { at: "9", vi: "x" }] };
    expect(await translateLines([{ at: "1", en: "Hello" }])).toEqual({ "1": "Xin chào" });
    reply = { questions: [{ prompt_en: "Q", prompt_vi: "", options: ["a", "b"], answer: 1, notes: ["no", ""], explanation_en: "", explanation_vi: "" }, { prompt_en: "Bad", prompt_vi: "", options: ["a", "b"], answer: 7, notes: [], explanation_en: "", explanation_vi: "" }] };
    expect(await readingQuestions("s", "L", "text")).toMatchObject([{ source_key: "read1", answer: "1", ai: true, step: "paragraph" }]);
    reply = { nonsense: true };
    await expect(translateLines([{ at: "1", en: "Hello" }])).rejects.toThrow("AI_FAILED");
  });
});
