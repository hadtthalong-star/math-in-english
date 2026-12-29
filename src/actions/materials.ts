"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { errorText } from "@/lib/errors";
import { itemsOf } from "@/lib/import/classify";
import { corrected, correctionsFor, homeOf, pending, wordOfPdf, type OpenFlag } from "@/lib/import/corrections";
import { advance, filePath, pdfPath, type Source, type Step } from "@/lib/import/store";
import { type Fixes } from "@/lib/import/text";
import { KINDS, type Block, type Kind } from "@/lib/import/types";
import { parseProject } from "@/lib/teach/project";

const staff = () => ctx("teacher", "admin");
const newSource = z.object({
  title: z.string().trim().min(1, "required").max(200),
  file_name: z.string().trim().min(1).max(200),
  kind: z.enum(["docx", "pdf"]),
  size_bytes: z.number().int().min(1).max(52428800),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  grade: z.number().int().min(6).max(9),
});

export type Added = { id?: string; path?: string; copy?: boolean; exists?: boolean; error?: string };

/** Registers a file by its fingerprint. The same file always leads back to the first record. */
export async function addSource(input: z.input<typeof newSource>): Promise<Added> {
  const { supabase, t, user } = await staff();
  const parsed = newSource.safeParse(input);
  if (!parsed.success) return { error: invalid(t, parsed.error).error };
  const find = (sha256 = parsed.data.sha256) => supabase.from("material_sources").select("id, kind, status, uploaded_by").eq("sha256", sha256).maybeSingle();
  const word = wordOfPdf(parsed.data.sha256);
  if (word) {
    const { data: twin } = await find(word);
    if (twin?.status !== "ready") return { error: t("Đây là bản PDF của một tệp Word. Hãy nhập tệp Word trước, sau đó tải PDF này lên để gắn kèm; không cần AI đọc lại.", "This is the PDF copy of a Word file. Import the Word file first, then upload this PDF to attach it; AI does not need to read it.") };
    const { data: held } = await supabase.storage.from("materials").list(twin.id, { search: "copy.pdf" });
    if (held?.length || (user.role !== "admin" && twin.uploaded_by !== user.id)) return { id: twin.id, exists: true };
    return { id: twin.id, path: pdfPath(twin.id), copy: true };
  }
  let { data: row } = await find();
  if (!row) {
    const { error } = await supabase.from("material_sources").insert(parsed.data);
    if (error && error.code !== "23505") return { error: errorText(error, t) };
    row = (await find()).data;
    if (!row) return { error: t("Có lỗi khi lưu. Hãy thử lại.", "Saving failed. Try again.") };
  }
  const mine = user.role === "admin" || row.uploaded_by === user.id;
  if (row.status !== "uploaded" || !mine) return { id: row.id, exists: true };
  return { id: row.id, path: filePath(row) };
}

export async function runSource(id: string): Promise<{ step?: Step; error?: string }> {
  const { supabase, t } = await staff();
  const { data: source } = await supabase.from("material_sources").select("id, kind, sha256, grade, file_name").eq("id", id).maybeSingle();
  if (!source) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  try {
    const step = await advance(supabase, source as Source);
    if (step.state === "ready") revalidatePath("/teacher/materials", "layout");
    return { step };
  } catch (error) {
    return { error: errorText({ message: error instanceof Error ? error.message : "" }, t) };
  }
}

export async function deleteSource(id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: source } = await supabase.from("material_sources").select("id, kind, sections:material_sections(assets, published)").eq("id", id).maybeSingle();
  if (!source) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  if (source.sections.some((s) => s.published)) return { error: errorText({ message: "MATERIAL_PUBLISHED" }, t) };
  const files = [filePath(source), pdfPath(id), ...new Set(source.sections.flatMap((s) => s.assets as string[]))];
  await supabase.storage.from("materials").remove(files);
  const { data, error } = await supabase.from("material_sources").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: errorText(error ?? { message: "NOT_ALLOWED" }, t) };
  revalidatePath("/teacher/materials");
  redirect("/teacher/materials");
}

export async function saveRights(id: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("admin");
  const { error } = await supabase.rpc("set_material_rights", { p_source: id, p_rights: String(data.get("rights")), p_note: String(data.get("note") ?? "") });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/", "layout");
  return { ok: t("Đã lưu quyền sử dụng.", "Permission saved.") };
}

const CALLS = { approve: "approve_sections", publish: "publish_sections", unpublish: "unpublish_sections" } as const;

export async function sectionsDo(what: keyof typeof CALLS, ids: string[]): Promise<Result> {
  const { supabase, t } = await staff();
  if (!Object.hasOwn(CALLS, what) || !z.array(z.uuid()).min(1).max(1000).safeParse(ids).success) return invalid(t);
  const { error } = await supabase.rpc(CALLS[what], { p_ids: ids });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/", "layout");
  const n = ids.length;
  return { ok: { approve: t(`Đã duyệt ${n} mục.`, `Approved: ${n}.`), publish: t(`Đã xuất bản ${n} mục.`, `Published: ${n}.`), unpublish: t(`Đã gỡ ${n} mục.`, `Taken down: ${n}.`) }[what] };
}

/** `choice` is "key section|position of the row"; empty removes the link. */
export async function linkAnswers(worksheet: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const [key, at] = String(data.get("row") ?? "").split("|");
  if (key && (!z.uuid().safeParse(key).success || !/^[\w.]{1,60}$/.test(at ?? ""))) return invalid(t);
  const { error } = await supabase.rpc("link_answers", { p: [{ worksheet, key: key || null, at }] });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher", "layout");
  return { ok: t("Đã lưu liên kết đáp án.", "Answer link saved.") };
}

export async function rejectSection(id: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const { error } = await supabase.rpc("reject_section", { p_id: id, p_note: String(data.get("note") ?? "").slice(0, 1000) });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/materials", "layout");
  return { ok: t("Đã trả lại kèm ghi chú.", "Sent back with your note.") };
}

export async function settleFlags(ids: string[], done: boolean): Promise<Result> {
  const { supabase, t } = await staff();
  for (const id of ids) {
    const { error } = await supabase.rpc("resolve_flag", { p_id: id, p_done: done });
    if (error) return { error: errorText(error, t) };
  }
  revalidatePath("/teacher/materials", "layout");
  return {};
}

/** Applies the prepared corrections next to the original text. Every section touched goes back to "pending" for a teacher to approve. */
export async function applyCorrections(id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: source } = await supabase.from("material_sources").select("sha256").eq("id", id).maybeSingle();
  const c = correctionsFor(source?.sha256);
  if (!c) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  const { data: all, error } = await supabase.from("material_sections").select("id, at_from, chapter_no, lesson_no, published, fixes").eq("source_id", id);
  const { data: flags, error: e1 } = await supabase.from("material_flags").select("id, section_id, code, at").eq("source_id", id).is("resolved_at", null).not("section_id", "is", null).limit(1000);
  if (error || e1) return { error: errorText((error ?? e1)!, t) };
  const todo = pending(c, all as Parameters<typeof pending>[1], flags as OpenFlag[]);
  const homes = new Set(todo.place.map((p) => p.id));
  for (const f of todo.fixes) {
    const home = homeOf(all, f.at);
    if (home && !home.published) homes.add(home.id);
  }
  const { data: rows, error: e2 } = homes.size ? await supabase.from("material_sections").select("id, kind, blocks, fixes").in("id", [...homes]) : { data: [], error: null };
  if (e2) return { error: errorText(e2, t) };
  let n = 0;
  const work = await Promise.all((rows as (Stored & { id: string })[]).map(async (s) => {
    const fixes = { ...s.fixes };
    for (const f of corrected(todo.fixes, s.blocks)) {
      fixes[f.at] = f.text;
      const { error: e } = await supabase.rpc("fix_block", { p_id: s.id, p_at: f.at, p_text: f.text, p_items: itemsOf(s.kind, s.blocks, fixes) });
      if (e) return e;
      n++;
    }
    for (const p of todo.place.filter((x) => x.id === s.id)) {
      const { error: e } = await supabase.rpc("classify_section", { p_id: s.id, p_kind: s.kind, p_chapter: p.chapter, p_lesson: p.lesson, p_items: itemsOf(s.kind, s.blocks, fixes) });
      if (e) return e;
    }
  }));
  const failed = work.find(Boolean);
  if (failed) return { error: errorText(failed, t) };
  const settled = await Promise.all(todo.flags.map((f) => supabase.rpc("resolve_flag", { p_id: f.id, p_done: true })));
  const bad = settled.find((r) => r.error);
  if (bad) return { error: errorText(bad.error!, t) };
  revalidatePath("/teacher/materials", "layout");
  const left = todo.fixes.length - n;
  return { ok: t(`Đã sửa ${n} chỗ, xếp lại ${todo.place.length} mục, đóng ${todo.flags.length} cảnh báo.`, `${n} corrections made, ${todo.place.length} sections placed, ${todo.flags.length} notes closed.`) + (left ? t(` ${left} chỗ nằm trong mục đã xuất bản nên chưa sửa; gỡ mục xuống rồi bấm lại.`, ` ${left} are in published sections and were left alone; take those down and try again.`) : "") };
}

type Stored = { source_id: string; kind: Kind; blocks: Block[]; fixes: Fixes };
const load = async (supabase: Awaited<ReturnType<typeof staff>>["supabase"], id: string) =>
  (await supabase.from("material_sections").select("source_id, kind, blocks, fixes").eq("id", id).maybeSingle()).data as Stored | null;

/** Saves a correction next to the original, or removes it when `reset` is set. */
export async function fixBlock(id: string, at: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const s = await load(supabase, id);
  const text = data.get("reset") ? null : String(data.get("text") ?? "").replace(/\r/g, "").trim();
  if (!s || text === "") return invalid(t);
  const fixes = { ...s.fixes };
  if (text === null) delete fixes[at];
  else fixes[at] = text;
  const { error } = await supabase.rpc("fix_block", { p_id: id, p_at: at, p_text: text, p_items: itemsOf(s.kind, s.blocks, fixes) });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/materials", "layout");
  // Closes the form and returns to the passage, which now shows the correction.
  redirect(`/teacher/materials/${s.source_id}/${id}#b-${at}`);
}

const number = (max: number) => z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(max)]);
export async function classifySection(id: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const parsed = z.object({ kind: z.enum(KINDS), chapter: number(99), lesson: number(200) }).safeParse(Object.fromEntries(data));
  const s = await load(supabase, id);
  if (!parsed.success || !s) return invalid(t);
  const { kind, chapter, lesson } = parsed.data;
  const { error } = await supabase.rpc("classify_section", { p_id: id, p_kind: kind, p_chapter: chapter, p_lesson: lesson, p_items: itemsOf(kind, s.blocks, s.fixes) });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/materials", "layout");
  return { ok: t("Đã lưu phân loại.", "Classification saved.") };
}

/** Turns a published mini project into a draft assignment that the teacher then sets for a class. */
export async function projectFromMaterial(id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: s } = await supabase.from("material_sections").select("title, grade, chapter_no, blocks, fixes, assets").eq("id", id).eq("kind", "mini_project").eq("published", true).maybeSingle();
  if (!s) return { error: errorText({ message: "NOT_APPROVED" }, t) };
  const { parts, rubric } = parseProject(s.title, s.blocks as Block[], s.fixes as Fixes, s.assets as string[]);
  if (!rubric.length) return { error: t("Mini Project này không có bảng tiêu chí chấm.", "This mini project has no scoring table.") };
  const source_label = [`${t("Lớp", "Grade")} ${s.grade}`, s.chapter_no && `${t("Chương", "Chapter")} ${s.chapter_no}`].filter(Boolean).join(", ");
  const { data: row, error } = await supabase.from("projects").insert({ title_en: s.title.slice(0, 200), title_vi: s.title.slice(0, 200), parts, section_id: id, source_label, grade: s.grade, rubric, published: false }).select("id").single();
  if (error) return { error: errorText(error, t) };
  redirect(`/teacher/projects/${row.id}`);
}
