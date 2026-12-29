"use server";

import { viTitle } from "@/lib/lang";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { packFor } from "@/lib/lesson/packs";
import { answersFor } from "@/lib/lesson/packs/answers";
import { errorText } from "@/lib/errors";
import { blank, blockText, paras, paraText, type Fixes } from "@/lib/import/text";
import type { Block, Kind } from "@/lib/import/types";
import { readingQuestions, suggestItems, translateLines, type SuggestionFields } from "@/lib/lesson/ai";
import { generate, type SourceSection } from "@/lib/lesson/generate";
import { termKey } from "@/lib/lesson/load";
import { draftAnswer } from "@/lib/lesson/steps";

const staff = () => ctx("teacher", "admin");
const denied = { message: "NOT_ALLOWED" };
const refresh = (lesson: string) => {
  revalidatePath(`/teacher/lessons/${lesson}/activities`);
  revalidatePath(`/lessons/${lesson}`);
};

type Built = { error: string } | { n: number; drafted: number; waiting: boolean };
async function build({ supabase, t }: Awaited<ReturnType<typeof staff>>, lessonId: string): Promise<Built> {
  const { data: sections, error } = await supabase.from("material_sections").select("id, source_id, kind, blocks, fixes, chapter_no, lesson_no, lesson_title, source:material_sources!inner(sha256)").eq("lesson_id", lessonId).eq("status", "approved").eq("published", true).order("position");
  if (error) return { error: errorText(error, t) };
  if (!sections.length) return { error: t("Bài này chưa có mục học liệu nào được xuất bản.", "No published material belongs to this lesson.") };
  const first = sections[0];
  const { data: links, error: e1 } = await supabase.from("material_links").select("worksheet_id, key_id, key_at").in("worksheet_id", sections.filter((s) => s.kind === "worksheet").map((s) => s.id));
  if (e1) return { error: errorText(e1, t) };
  const linked = links.length ? `,id.in.(${links.map((l) => l.key_id).join(",")})` : "";
  const { data: keys, error: e2 } = await supabase.from("material_sections").select("id, kind, blocks, fixes, status").eq("source_id", first.source_id).eq("kind", "answer_key").or(`chapter_no.eq.${first.chapter_no}${linked}`);
  if (e2) return { error: errorText(e2, t) };
  const ready = keys.filter((k) => k.status === "approved");
  const items = generate({ no: first.lesson_no, title: first.lesson_title }, sections as unknown as SourceSection[], ready as SourceSection[], links);
  const { data: n, error: e3 } = await supabase.rpc("add_lesson_items", { p_lesson: lessonId, p_items: items });
  if (e3) return { error: errorText(e3, t) };
  // The original has no answer for these: a prepared one is offered, and only a teacher can accept it.
  const drafts = answersFor((first.source as unknown as { sha256: string }).sha256, first.lesson_no);
  const bare = items.flatMap((i) => (!i.answer && i.source_key && drafts[i.source_key] ? [i.source_key] : []));
  const { data: open, error: e4 } = bare.length ? await supabase.from("lesson_items").select("id, source_key").eq("lesson_id", lessonId).eq("approved", false).in("source_key", bare) : { data: [], error: null };
  if (e4) return { error: errorText(e4, t) };
  const set = await Promise.all(open.map((i) => supabase.from("lesson_item_keys").update({ suggestion: { answer: drafts[i.source_key!], prompt_vi: "", hint_en: "", hint_vi: "", explanation_en: "", explanation_vi: "" } }).eq("item_id", i.id)));
  const failed = set.find((r) => r.error);
  if (failed) return { error: errorText(failed.error!, t) };
  refresh(lessonId);
  return { n, drafted: open.length, waiting: keys.length > ready.length };
}
const drafted = (n: number, t: (vi: string, en: string) => string) => (n ? t(` ${n} bài không có đáp án trong tài liệu đã kèm đáp án nháp do AI soạn, chờ thầy cô duyệt.`, ` ${n} exercises without an answer in the file have an AI draft waiting for your approval.`) : "");

/** Builds quizzes and worksheet answers from approved original sections. */
export async function buildActivities(lessonId: string): Promise<Result> {
  const c = await staff();
  const { t } = c;
  const r = await build(c, lessonId);
  if ("error" in r) return r;
  return { ok: t(`Đã tạo hoặc cập nhật ${r.n} bản nháp.`, `${r.n} drafts created or updated.`) + drafted(r.drafted, t) + (r.waiting ? t(" Đáp án của chương này chưa được duyệt nên chưa dùng tới; duyệt đáp án rồi bấm lại.", " The chapter's answer key is not approved yet, so it was not used; approve it and build again.") : "") };
}

const lessonsOf = async (supabase: Awaited<ReturnType<typeof staff>>["supabase"], sourceId: string) => {
  const { data, error } = await supabase.from("material_sections").select("lesson_id").eq("source_id", sourceId).eq("published", true).not("lesson_id", "is", null);
  return { ids: [...new Set((data ?? []).map((s) => s.lesson_id as string))], error };
};

/** The same as "Build activities", for every published lesson of one file. */
export async function buildSource(sourceId: string): Promise<Result> {
  const c = await staff();
  const { t } = c;
  const { ids, error } = await lessonsOf(c.supabase, sourceId);
  if (error) return { error: errorText(error, t) };
  if (!ids.length) return { error: t("Chưa có bài nào được xuất bản từ tài liệu này.", "No lesson has been published from this file.") };
  const sum = { n: 0, drafted: 0, waiting: 0 };
  const failed: string[] = [];
  const rest = [...ids];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let id; (id = rest.shift()); ) {
      const r = await build(c, id);
      if ("error" in r) failed.push(r.error);
      else { sum.n += r.n; sum.drafted += r.drafted; sum.waiting += Number(r.waiting); }
    }
  }));
  if (failed.length) return { error: t(`${failed.length}/${ids.length} bài chưa tạo được: `, `${failed.length} of ${ids.length} lessons failed: `) + failed[0] };
  revalidatePath(`/teacher/materials/${sourceId}`);
  return { ok: t(`Đã tạo ${sum.n} câu nháp cho ${ids.length} bài.`, `${sum.n} draft questions for ${ids.length} lessons.`) + drafted(sum.drafted, t) + (sum.waiting ? t(` ${sum.waiting} bài còn thiếu đáp án vì mục đáp án chưa duyệt.`, ` ${sum.waiting} lessons lack answers because the answer key is not approved.`) : "") };
}

/** Approves the drafts whose question and answer both come from the original file. */
export async function approveOriginal(sourceId: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { ids, error } = await lessonsOf(supabase, sourceId);
  if (error) return { error: errorText(error, t) };
  let n = 0;
  for (const lesson of ids) {
    const { data, error: e } = await supabase.from("lesson_items").select("id, key:lesson_item_keys!inner(answer)").eq("lesson_id", lesson).eq("approved", false).eq("ai", false).neq("key.answer", "");
    if (e) return { error: errorText(e, t) };
    if (!data.length) continue;
    const { data: done, error: e2 } = await supabase.from("lesson_items").update({ approved: true }).in("id", data.map((i) => i.id)).select("id");
    if (e2) return { error: errorText(e2, t) };
    n += done.length;
    refresh(lesson);
  }
  revalidatePath(`/teacher/materials/${sourceId}`);
  return { ok: t(`Đã duyệt ${n} câu có đáp án gốc. Câu dùng đáp án nháp vẫn chờ thầy cô đọc ở từng bài.`, `${n} questions with an original answer approved. Drafted answers still wait for you in each lesson.`) };
}

export async function approveItems(lessonId: string, ids: string[], approved: boolean): Promise<Result> {
  const { supabase, t } = await staff();
  if (!z.array(z.uuid()).max(500).safeParse(ids).success) return invalid(t);
  if (approved) {
    // The teacher sees the drafted answer beside the button, so approving the question accepts it.
    const { data: rows, error: e } = await supabase.from("lesson_items").select("id, step, type, prompt_en, prompt_vi, options, unit, hint_en, hint_vi, key:lesson_item_keys(answer, explanation_en, explanation_vi, notes, suggestion)").eq("lesson_id", lessonId).in("id", ids);
    if (e) return { error: errorText(e, t) };
    for (const { id, key, ...item } of rows as unknown as (Record<string, unknown> & { id: string; key: { answer: string; suggestion: SuggestionFields | null } | null })[]) {
      const answer = draftAnswer(key);
      if (!answer) continue;
      const { error: e2 } = await supabase.rpc("save_lesson_item", { p_id: id, p_lesson: lessonId, p: { ...item, ...key, answer, suggestion: undefined } });
      if (e2) return { error: errorText(e2, t) };
    }
  }
  const { data, error } = await supabase.from("lesson_items").update({ approved }).eq("lesson_id", lessonId).in("id", ids).select("id");
  if (error || !data.length) return { error: errorText(error ?? denied, t) };
  refresh(lessonId);
  return {};
}

export async function deleteItem(lessonId: string, id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data, error } = await supabase.from("lesson_items").delete().eq("lesson_id", lessonId).eq("id", id).select("id");
  if (error || !data.length) return { error: errorText(error ?? denied, t) };
  refresh(lessonId);
  return {};
}

const long = z.string().trim().max(5000);
const itemForm = z.object({
  step: z.enum(["words", "notation", "sentences", "paragraph", "practice"]),
  type: z.enum(["mcq", "truefalse", "numeric", "text", "open"]),
  prompt_en: long.min(1, "required"), prompt_vi: long, options: long, notes: long, answer: long, unit: z.string().trim().max(40),
  hint_en: long, hint_vi: long, explanation_en: long, explanation_vi: long,
});

export async function saveItem(lessonId: string, id: string | null, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const parsed = itemForm.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const f = parsed.data;
  const options = f.type === "mcq" ? f.options.split("\n").map((x) => x.trim()).filter(Boolean) : [];
  const notes = f.type === "mcq" ? f.notes.split("\n").map((x) => x.trim().replace(/^-$/, "")).slice(0, options.length) : [];
  // Teachers number options from 1.
  const answer = f.type === "mcq" ? (/^\d$/.test(f.answer) ? String(Number(f.answer) - 1) : "") : f.type === "truefalse" ? f.answer.toLowerCase() : f.answer;
  const { error } = await supabase.rpc("save_lesson_item", { p_id: id, p_lesson: lessonId, p: { ...f, options, notes, answer } });
  if (error) return { error: errorText(error, t) };
  refresh(lessonId);
  return { ok: t("Đã lưu và duyệt.", "Saved and approved.") };
}

/** Saves pronunciations for the whole school. An empty box returns to the built-in one. */
export async function saveIpa(lessonId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const terms = data.getAll("term").map(String);
  const before = data.getAll("before").map(String);
  const now = data.getAll("ipa").map((x) => String(x).trim());
  const changed = terms.map((term, i) => ({ term: termKey(term), ipa: now[i], old: before[i] })).filter((x) => x.term && x.ipa !== x.old);
  if (changed.some((x) => x.ipa.length > 200)) return invalid(t);
  const set = new Map(changed.filter((x) => x.ipa).map((x) => [x.term, x.ipa]));
  const drop = changed.filter((x) => !x.ipa).map((x) => x.term);
  const { error } = set.size ? await supabase.from("pronunciations").upsert([...set].map(([term, ipa]) => ({ term, ipa }))) : { error: null };
  const { error: e2 } = drop.length ? await supabase.from("pronunciations").delete().in("term", drop) : { error: null };
  if (error || e2) return { error: errorText((error ?? e2)!, t) };
  refresh(lessonId);
  return { ok: t("Đã lưu phiên âm.", "Pronunciations saved.") };
}

export async function saveTranslation(lessonId: string, sectionId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const at = data.getAll("at").map(String);
  const vi = data.getAll("vi").map((x) => String(x).trim().slice(0, 5000));
  const lines = Object.fromEntries(at.map((a, i) => [a, vi[i]]).filter(([, v]) => v));
  const { data: old } = await supabase.from("section_translations").select("ai").eq("section_id", sectionId).maybeSingle();
  const { error } = await supabase.from("section_translations").upsert({ section_id: sectionId, lines, ai: old?.ai ?? false, approved: true });
  if (error) return { error: errorText(error, t) };
  refresh(lessonId);
  return { ok: t("Đã lưu bản dịch, học sinh xem được.", "Translation saved and visible to students.") };
}

/** Prepared additions for this lesson, all as drafts. Nothing a teacher has saved or approved is changed. */
export async function addPack(lessonId: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: sections, error } = await supabase.from("material_sections").select("id, kind, lesson_no, source:material_sources!inner(sha256), translation:section_translations(lines, approved)").eq("lesson_id", lessonId).eq("published", true);
  if (error) return { error: errorText(error, t) };
  const own = sections as unknown as { id: string; kind: Kind; lesson_no: number; source: { sha256: string }; translation: { lines: Record<string, string>; approved: boolean } | null }[];
  const pack = own[0] && packFor(own[0].source.sha256, own[0].lesson_no);
  if (!pack) return { error: errorText(denied, t) };
  const { data: items, error: e1 } = await supabase.from("lesson_items").select("id, source_key, hint_en, hint_vi, key:lesson_item_keys(suggestion)").eq("lesson_id", lessonId);
  if (e1) return { error: errorText(e1, t) };
  const rows = items as unknown as { id: string; source_key: string | null; hint_en: string; hint_vi: string; key: { suggestion: unknown } | null }[];
  if (!rows.some((r) => r.source_key && r.source_key in pack.fill)) return { error: t("Hãy bấm Tạo hoạt động trước, sau khi đã duyệt phiếu bài tập và đáp án của chương.", "Build the activities first, once the worksheet and the chapter's answer key are approved.") };
  const { data: n, error: e2 } = await supabase.rpc("add_lesson_items", { p_lesson: lessonId, p_items: pack.items.map(({ key, ...i }, k) => ({ ...i, source_key: key, options: i.options ?? [], notes: i.notes ?? [], position: 900 + k, ai: true })) });
  if (e2) return { error: errorText(e2, t) };
  const gaps = rows.filter((r) => r.source_key && r.source_key in pack.fill && !r.hint_en && !r.hint_vi && !r.key?.suggestion);
  const lines = own.filter((s) => pack.lines[s.kind] && !s.translation?.approved).map((s) => ({ section_id: s.id, lines: { ...pack.lines[s.kind], ...s.translation?.lines }, ai: true, approved: false }));
  const { data: lesson } = await supabase.from("lessons").select("title_en, title_vi").eq("id", lessonId).single();
  const named = !!lesson && !viTitle(lesson);
  const done = await Promise.all([
    ...(named ? [supabase.from("lessons").update({ title_vi: pack.title_vi }).eq("id", lessonId)] : []),
    ...gaps.map((r) => supabase.from("lesson_item_keys").update({ suggestion: { answer: "", ...pack.fill[r.source_key!] } }).eq("item_id", r.id)),
    ...(lines.length ? [supabase.from("section_translations").upsert(lines)] : []),
  ]);
  const failed = done.find((d) => d.error);
  if (failed) return { error: errorText(failed.error!, t) };
  refresh(lessonId);
  return { ok: t(`Đã thêm bản nháp: ${n} câu hỏi, gợi ý và lời giải cho ${gaps.length} câu, bản dịch ${lines.length} phần. ${named ? `Tên tiếng Việt của bài đã đặt là “${pack.title_vi}”, sửa được ở trang bài học. ` : ""}Hãy đọc và duyệt từng phần bên dưới.`, `Drafts added: ${n} questions, hints and solutions for ${gaps.length} questions, translations for ${lines.length} parts. ${named ? `The lesson now has the Vietnamese title “${pack.title_vi}”; change it on the lesson page. ` : ""}Read and approve each part below.`) };
}

// ---------- AI fills gaps only, and only as drafts ----------
async function withAi(lessonId: string, work: (c: Awaited<ReturnType<typeof staff>>) => Promise<Result>): Promise<Result> {
  const c = await staff();
  if (!aiReady()) return { error: errorText({ message: "AI_OFF" }, c.t) };
  const { data: lesson } = await c.supabase.from("lessons").select("created_by").eq("id", lessonId).maybeSingle();
  if (!lesson || (lesson.created_by !== c.user.id && c.user.role !== "admin")) return { error: errorText(denied, c.t) };
  try {
    const r = await work(c);
    refresh(lessonId);
    return r;
  } catch (error) {
    return { error: errorText({ message: error instanceof Error ? error.message : "" }, c.t) };
  }
}

type Row = { id: string; type: string; prompt_en: string; options: string[]; hint_en: string; hint_vi: string; key: { answer: string; explanation_en: string; explanation_vi: string; suggestion: unknown } | null };

/** Worksheet and teacher questions without a hint or explanation; vocabulary quizzes already explain themselves. */
export async function aiFillItems(lessonId: string): Promise<Result> {
  return withAi(lessonId, async ({ supabase, t }) => {
    const { data, error } = await supabase.from("lesson_items").select("id, type, prompt_en, options, hint_en, hint_vi, key:lesson_item_keys(answer, explanation_en, explanation_vi, suggestion), lesson:lessons(title_en)").eq("lesson_id", lessonId).in("step", ["practice", "paragraph"]).order("position");
    if (error) return { error: errorText(error, t) };
    const rows = data as unknown as (Row & { lesson: { title_en: string } })[];
    const gaps = rows.filter((r) => r.key && !r.key.suggestion && ((!r.hint_en && !r.hint_vi) || !r.key.explanation_vi || !r.key.answer)).slice(0, 20);
    if (!gaps.length) return { ok: t("Không còn phần nào thiếu.", "Nothing is missing.") };
    const found = await suggestItems(rows[0].lesson.title_en, gaps.map((g) => ({ id: g.id, type: g.type, question: g.prompt_en, options: g.options, answer: g.type === "mcq" ? (g.options[Number(g.key!.answer)] ?? "") : g.key!.answer, explanation: g.key!.explanation_en })));
    for (const [id, suggestion] of found) {
      const { error: e } = await supabase.from("lesson_item_keys").update({ suggestion }).eq("item_id", id);
      if (e) return { error: errorText(e, t) };
    }
    return { ok: t(`AI đã đề xuất cho ${found.size} câu. Mở từng câu để xem, sửa và lưu.`, `AI drafted suggestions for ${found.size} questions. Open each one to read, edit and save.`) };
  });
}

export async function aiReading(lessonId: string): Promise<Result> {
  return withAi(lessonId, async ({ supabase, t }) => {
    const { data, error } = await supabase.from("material_sections").select("id, blocks, fixes, lesson_title").eq("lesson_id", lessonId).eq("published", true).eq("kind", "worked_examples").order("position").limit(1).maybeSingle();
    if (error) return { error: errorText(error, t) };
    if (!data) return { error: t("Bài này không có ví dụ có lời giải.", "This lesson has no worked examples.") };
    const text = (data.blocks as Block[]).filter((b) => !blank(b)).map((b) => blockText(b, data.fixes as Fixes)).join("\n").slice(0, 30000);
    const { data: n, error: e } = await supabase.rpc("add_lesson_items", { p_lesson: lessonId, p_items: await readingQuestions(data.id, data.lesson_title, text) });
    return e ? { error: errorText(e, t) } : { ok: t(`Đã có ${n} câu đọc hiểu nháp để thầy cô duyệt.`, `${n} draft reading questions are ready for review.`) };
  });
}

export async function aiTranslate(lessonId: string, sectionId: string): Promise<Result> {
  return withAi(lessonId, async ({ supabase, t }) => {
    const { data, error } = await supabase.from("material_sections").select("blocks, fixes, translation:section_translations(lines)").eq("id", sectionId).eq("lesson_id", lessonId).maybeSingle();
    if (error || !data) return { error: errorText(error ?? denied, t) };
    const old = ((data.translation as unknown as { lines: Record<string, string> } | null)?.lines) ?? {};
    // Only lines nobody has translated yet.
    const lines = paras(data.blocks as Block[]).filter((p) => !blank(p) && !old[p.at]).map((p) => ({ at: p.at, en: paraText(p, data.fixes as Fixes) })).filter((l) => /[a-z]{3}/i.test(l.en.replace(/\$[^$]*\$/g, "")));
    if (!lines.length) return { ok: t("Không còn dòng nào thiếu bản dịch.", "Every line has a translation.") };
    const added = await translateLines(lines);
    const { error: e } = await supabase.from("section_translations").upsert({ section_id: sectionId, lines: { ...added, ...old }, ai: true, approved: false });
    return e ? { error: errorText(e, t) } : { ok: t("AI đã dịch nháp. Đọc lại, sửa rồi bấm Lưu để học sinh xem được.", "AI drafted the translation. Read and correct it, then save to show it to students.") };
  });
}
