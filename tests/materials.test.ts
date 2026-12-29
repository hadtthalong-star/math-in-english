// Import, review and publishing against the LOCAL Supabase stack, with a stand-in for the Claude API.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { advance, filePath, type Source } from "../src/lib/import/store";
import { makeDocx } from "./make-docx";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);
type User = { c: SupabaseClient; id: string };
async function user(name: string, role = "student"): Promise<User> {
  const c = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signUp({ email: `m-${name}.${run}@example.com`, password: "password-123", options: { data: { full_name: name, grade: 6 } } });
  if (error) throw error;
  if (role !== "student") sql(`update profiles set role='${role}' where id='${data.user!.id}'`);
  return { c, id: data.user!.id };
}
const ok = <D,>(r: { data: D; error: unknown }) => { expect(r.error).toBeNull(); return r.data as NonNullable<D>; };
const fails = (r: { error: { message: string } | null }, msg: string) => expect(r.error?.message).toContain(msg);

async function register(u: User, bytes: Uint8Array, kind: "docx" | "pdf"): Promise<Source> {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  ok(await u.c.from("material_sources").insert({ title: `M ${run}`, file_name: `m.${kind}`, kind, size_bytes: bytes.length, sha256, grade: 6 }));
  const source = ok(await u.c.from("material_sources").select("id, kind, sha256, grade, file_name").eq("sha256", sha256).single()) as Source;
  ok(await u.c.storage.from("materials").upload(filePath(source), bytes, { contentType: kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  return source;
}

let student: User, teacher: User, other: User, admin: User, source: Source;
type Row = { id: string; kind: string; blocks: unknown; assets: string[]; items: Record<string, unknown>[] };
let rows: Row[];
const of = (kind: string) => rows.find((r) => r.kind === kind)!;
const rpc = (u: User, name: string, args: object) => u.c.rpc(name, args);
const settle = async (id: string) => { for (const f of ok(await teacher.c.from("material_flags").select("id").eq("section_id", id))) ok(await rpc(teacher, "resolve_flag", { p_id: f.id, p_done: true })); };

beforeAll(async () => {
  // Only what earlier runs of this test left behind.
  sql("delete from lessons where id in (select lesson_id from material_sections s join material_sources m on m.id = s.source_id where m.title like 'M %'); delete from material_sources where title like 'M %'");
  [student, teacher, other, admin] = await Promise.all([user("student"), user("teacher", "teacher"), user("other", "teacher"), user("admin", "admin")]);
  source = await register(teacher, makeDocx(run), "docx");
  expect(await advance(teacher.c, source)).toEqual({ state: "ready" });
  rows = ok(await teacher.c.from("material_sections").select("id, kind, blocks, assets, items").eq("source_id", source.id).order("position")) as Row[];
});

describe("import", () => {
  it("stores sections with their source, position and pictures", async () => {
    expect(rows.map((r) => r.kind)).toContain("answer_key");
    const picture = of("worked_examples").assets[0];
    expect(picture.startsWith(`${source.id}/media/`)).toBe(true);
    expect((await teacher.c.storage.from("materials").download(picture)).error).toBeNull();
  });
  it("links each worksheet to its answers, for staff only", async () => {
    const w = of("worksheet").id, key = of("answer_key").id;
    const link = async (u: User) => ok(await u.c.from("material_links").select("key_id, key_at").eq("worksheet_id", w));
    const [first] = await link(teacher);
    expect(first.key_id).toBe(key);
    expect(await link(student)).toEqual([]);
    expect((await teacher.c.from("material_links").insert({ worksheet_id: w, key_id: key, key_at: "1" })).error).not.toBeNull();
    const set = (u: User, k: string | null) => rpc(u, "link_answers", { p: [{ worksheet: w, key: k, at: first.key_at }] });
    fails(await set(other, key), "NOT_ALLOWED");
    fails(await set(student, key), "NOT_ALLOWED");
    fails(await set(teacher, of("vocabulary").id), "NOT_ALLOWED");
    ok(await set(teacher, null));
    expect(await link(teacher)).toEqual([]);
    ok(await set(teacher, key));
    expect(await link(teacher)).toEqual([first]);
  });
  it("registers the same file only once", async () => {
    const { sha256 } = source;
    expect((await other.c.from("material_sources").insert({ title: "copy", file_name: "x.docx", kind: "docx", size_bytes: 1, sha256, grade: 6 })).error?.code).toBe("23505");
  });
  it("stops at a file that differs from its fingerprint", async () => {
    await expect(advance(teacher.c, { ...source, sha256: "0".repeat(64) })).rejects.toThrow("FILE_CHANGED");
  });
  it("cannot be forged: status, review and originals are closed to direct writes", async () => {
    expect((await teacher.c.from("material_sections").update({ status: "approved", published: true }).eq("id", rows[0].id)).error).not.toBeNull();
    expect((await admin.c.from("material_sources").update({ rights: "permitted" }).eq("id", source.id)).error).not.toBeNull();
    expect((await teacher.c.from("material_sections").insert({ source_id: source.id, position: 999, grade: 6, kind: "other", at_from: "1", at_to: "1", blocks: [] })).error).not.toBeNull();
    expect(() => sql(`update material_sections set blocks='[]' where id='${rows[0].id}'`)).toThrow("ORIGINAL_LOCKED");
    expect((await student.c.from("material_sources").insert({ title: "x", file_name: "x.docx", kind: "docx", size_bytes: 1, sha256: "1".repeat(64) })).error).not.toBeNull();
  });
});

describe("review and publishing", () => {
  it("shows students nothing before publishing", async () => {
    for (const t of ["material_sources", "material_flags", "material_ocr"]) expect(ok(await student.c.from(t).select("*"))).toEqual([]);
    // Other test files may publish their own sections at the same time.
    expect(ok(await student.c.from("material_sections").select("*").eq("source_id", source.id))).toEqual([]);
    expect((await student.c.storage.from("materials").download(of("worked_examples").assets[0])).error).not.toBeNull();
    fails(await rpc(student, "approve_sections", { p_ids: [rows[0].id] }), "NOT_ALLOWED");
    fails(await rpc(other, "approve_sections", { p_ids: [rows[0].id] }), "NOT_ALLOWED");
  });
  it("blocks approval while an error is open, and keeps the reviewer's note", async () => {
    const { id } = of("expressions");
    fails(await rpc(teacher, "reject_section", { p_id: id, p_note: " " }), "NOTE_REQUIRED");
    ok(await rpc(teacher, "reject_section", { p_id: id, p_note: "Missing line" }) as { data: unknown; error: unknown });
    fails(await rpc(teacher, "approve_sections", { p_ids: [id] }), "OPEN_ERRORS");
    await settle(id);
    expect((await rpc(teacher, "approve_sections", { p_ids: [id] })).error).toBeNull();
  });
  it("keeps the original beside a correction and sends it back to review", async () => {
    const v = of("vocabulary");
    const items = v.items.map((x, i) => (i ? x : { ...x, vi: "tử số (sửa)" }));
    await settle(v.id);
    expect((await rpc(teacher, "approve_sections", { p_ids: [v.id] })).error).toBeNull();
    expect((await rpc(teacher, "fix_block", { p_id: v.id, p_at: "1.r2c2.1", p_text: "tử số (sửa)", p_items: items })).error).toBeNull();
    const after = ok(await teacher.c.from("material_sections").select("status, blocks, fixes").eq("id", v.id).single());
    expect(after).toEqual({ status: "pending", blocks: v.blocks, fixes: { "1.r2c2.1": "tử số (sửa)" } });
  });
  it("needs approval AND an administrator's permission", async () => {
    const ids = [of("vocabulary").id, of("worked_examples").id, of("answer_key").id];
    fails(await rpc(teacher, "publish_sections", { p_ids: ids }), "NO_RIGHTS");
    fails(await rpc(teacher, "set_material_rights", { p_source: source.id, p_rights: "permitted", p_note: "x" }), "NOT_ALLOWED");
    fails(await rpc(admin, "set_material_rights", { p_source: source.id, p_rights: "permitted", p_note: "" }), "NOTE_REQUIRED");
    expect((await rpc(admin, "set_material_rights", { p_source: source.id, p_rights: "permitted", p_note: "Letter 12" })).error).toBeNull();
    fails(await rpc(teacher, "publish_sections", { p_ids: ids }), "NOT_APPROVED");
    for (const id of ids) await settle(id);
    expect((await rpc(teacher, "approve_sections", { p_ids: ids })).error).toBeNull();
    fails(await rpc(other, "publish_sections", { p_ids: ids }), "NOT_ALLOWED");
    expect((await rpc(teacher, "publish_sections", { p_ids: ids })).error).toBeNull();
  });
  it("gives students the published lesson, never the answer key", async () => {
    const seen = ok(await student.c.from("material_sections").select("kind, lesson_id").eq("source_id", source.id));
    expect(seen.map((s) => s.kind).sort()).toEqual(["vocabulary", "worked_examples"]);
    const words = ok(await student.c.from("vocabulary").select("term_en, meaning_vi").eq("lesson_id", seen[0].lesson_id).order("position"));
    expect(words).toEqual([{ term_en: "numerator", meaning_vi: "tử số (sửa)" }, { term_en: "denominator", meaning_vi: "mẫu số" }]);
    expect((await student.c.storage.from("materials").download(of("worked_examples").assets[0])).error).toBeNull();
    expect((await student.c.storage.from("materials").download(filePath(source))).error).not.toBeNull();
  });
  it("does not lose imported words when the lesson is edited by hand", async () => {
    const l = ok(await teacher.c.from("lessons").select("*").eq("lesson_no", 1).eq("created_by", teacher.id).single());
    ok(await rpc(teacher, "save_lesson", { p_id: l.id, p: l, p_vocab: [{ term_en: "own", meaning_vi: "riêng" }] }));
    expect(ok(await teacher.c.from("vocabulary").select("term_en").eq("lesson_id", l.id))).toHaveLength(3);
    ok(await rpc(teacher, "save_lesson", { p_id: l.id, p: l, p_vocab: [] }));
  });
  it("locks what is published, and withdrawing permission takes everything down", async () => {
    fails(await rpc(teacher, "fix_block", { p_id: of("vocabulary").id, p_at: "1", p_text: "x", p_items: [] }), "MATERIAL_PUBLISHED");
    expect(ok(await teacher.c.from("material_sources").delete().eq("id", source.id).select("id"))).toEqual([]);
    expect((await rpc(admin, "set_material_rights", { p_source: source.id, p_rights: "denied", p_note: "Withdrawn" })).error).toBeNull();
    expect(ok(await student.c.from("material_sections").select("id").eq("source_id", source.id))).toEqual([]);
    expect(ok(await student.c.from("vocabulary").select("id").eq("section_id", of("vocabulary").id))).toEqual([]);
    expect(ok(await student.c.from("lessons").select("id").eq("lesson_no", 1).eq("created_by", teacher.id))).toEqual([]);
    fails(await rpc(teacher, "material_claim", { p_source: source.id }), "MATERIAL_REVIEWED");
  });
});

describe("scanned PDF", () => {
  let api: Server;
  const calls: { pages: number; body: Record<string, unknown> }[] = [];
  let failNext = 0;
  beforeAll(async () => {
    api = createServer((req, res) => {
      const parts: Buffer[] = [];
      req.on("data", (d) => parts.push(d)).on("end", async () => {
        const body = JSON.parse(Buffer.concat(parts).toString());
        const pages = (await PDFDocument.load(body.messages[0].content[0].source.data)).getPageCount();
        calls.push({ pages, body });
        if (failNext-- > 0) { res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "no" } })); return; }
        const b = (type: string, text: string, rows: string[][] = []) => ({ page: 1, type, text, rows, uncertain: false });
        const text = JSON.stringify({ blocks: [b("part_heading", "PART 1: VOCABULARY AND WORKSHEETS"), b("heading", "CHAPTER 9: DATA"), b("heading", "Lesson 40. Data"), b("paragraph", "1. Key vocabulary"), b("table", "", [["English", "Vietnamese", "Example sentence"], ["data", "dữ liệu", "We collect data."]])] });
        const ev = (e: { type: string }) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`;
        res.writeHead(200, { "content-type": "text/event-stream" }).end([
          { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "stand-in", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
          { type: "content_block_stop", index: 0 },
          { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } },
          { type: "message_stop" },
        ].map(ev).join(""));
      });
    });
    await new Promise<void>((r) => api.listen(0, "127.0.0.1", r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(api.address() as { port: number }).port}`;
  });
  afterAll(() => api.close());

  it("reads page groups once, resumes after a failure and never reads them again", async () => {
    const pdf = await PDFDocument.create();
    for (let i = 0; i < 18; i++) pdf.addPage();
    pdf.setTitle(run);
    const bytes = await pdf.save();
    const scan = await register(teacher, bytes, "pdf");
    delete process.env.ANTHROPIC_API_KEY;
    await expect(advance(teacher.c, scan)).rejects.toThrow("OCR_OFF");
    process.env.ANTHROPIC_API_KEY = "stand-in";
    expect(await advance(teacher.c, scan)).toEqual({ state: "reading", done: 3, total: 5 });
    failNext = 1;
    await expect(advance(teacher.c, scan)).rejects.toThrow("OCR_FAILED");
    expect(await advance(teacher.c, scan)).toEqual({ state: "ready" });
    // 5 groups plus the one that failed; the last group holds the two pages left over.
    expect(calls.map((c) => c.pages).sort()).toEqual(expect.arrayContaining([2, 4]));
    expect(calls).toHaveLength(6);
    expect(calls[0].body).toMatchObject({ stream: true, fallbacks: "default", output_config: { effort: "medium", format: { type: "json_schema" } } });
    // Delete and add the same file again: everything comes from the store.
    ok(await teacher.c.storage.from("materials").remove([filePath(scan)]));
    ok(await teacher.c.from("material_sources").delete().eq("id", scan.id).select("id"));
    expect(await advance(other.c, await register(other, bytes, "pdf"))).toEqual({ state: "ready" });
    expect(calls).toHaveLength(6);
  });
});
