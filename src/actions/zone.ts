"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { errorText } from "@/lib/errors";
import { fromLocalInput } from "@/lib/lang";
import type { AnswerLink } from "@/lib/lesson/generate";
import { STEPS } from "@/lib/lesson/steps";
import { draftPart, draftPlan, lessonMaterial } from "@/lib/teach/ai";
import { nameOf, placeOf, section, type BankSection } from "@/lib/teach/bank";
import { addDoc, lessonFor, type C } from "@/lib/teach/docs";
import { isPlan, minutesIn, parsePlan, partText, reflectionQuestions, taught, template, type Piece, type PlanPart } from "@/lib/teach/plan";
import { keepOrigin } from "@/lib/teach/question";
import { Sheet, type SheetContent } from "@/lib/teach/schema";
import { fromWorksheet } from "@/lib/teach/sheet";

const staff = () => ctx("teacher", "admin");
const NO = { message: "NOT_ALLOWED" };
const uuid = z.uuid();
const optional = z.union([z.literal("").transform(() => null), z.uuid()]);
const parse = (s: unknown): unknown => { try { return JSON.parse(String(s)); } catch { return null; } };

// ---------- favourites ----------
const favourite = z.object({ kind: z.enum(["section", "term", "notation", "phrase", "doc"]), ref: z.string().min(1).max(300), title: z.string().min(1), detail: z.string(), href: z.string().startsWith("/teacher") });
export type Favourite = z.infer<typeof favourite>;
export async function setFavourite(item: Favourite, on: boolean): Promise<Result> {
  const { supabase, t, user } = await staff();
  const p = favourite.safeParse(item);
  if (!p.success) return invalid(t, p.error);
  const { kind, ref } = p.data;
  const { error } = on
    ? await supabase.from("favourites").upsert({ ...p.data, title: p.data.title.slice(0, 1000), detail: p.data.detail.slice(0, 1000) }, { onConflict: "user_id,kind,ref", ignoreDuplicates: true })
    : await supabase.from("favourites").delete().eq("user_id", user.id).eq("kind", kind).eq("ref", ref);
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher", "layout");
  return {};
}

// ---------- classroom phrases ----------
const phrase = z.object({ id: optional, category: z.enum(["assign", "discuss", "feedback"]), text_en: z.string().trim().min(1, "required").max(500), text_vi: z.string().trim().max(500) });
/** Editing a shared phrase makes the teacher's own copy; the shared one stays. */
export async function savePhrase(data: FormData): Promise<Result> {
  const { supabase, t, user } = await staff();
  const p = phrase.safeParse(Object.fromEntries(data));
  if (!p.success) return invalid(t, p.error);
  const { id, ...row } = p.data;
  const own = id && (await supabase.from("phrases").select("owner_id").eq("id", id).maybeSingle()).data?.owner_id === user.id;
  const { error } = own ? await supabase.from("phrases").update(row).eq("id", id) : await supabase.from("phrases").insert(row);
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/classroom");
  return { ok: own ? t("Đã lưu.", "Saved.") : t("Đã thêm vào mẫu câu của tôi.", "Added to your phrases.") };
}
export async function removePhrase(id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data, error } = await supabase.from("phrases").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: errorText(error ?? NO, t) };
  revalidatePath("/teacher/classroom");
  return {};
}

// ---------- own copies ----------
export async function copySection(id: string): Promise<Result> {
  const c = await staff();
  const s = await section(c.supabase, id);
  if (!s) return { error: errorText(NO, c.t) };
  const base = { kind: s.kind, title: nameOf(s), grade: s.grade, section_id: s.id, copied: true, source_label: placeOf(s, c.t) };
  if (isPlan(s.kind)) return addDoc(c, { ...base, content: { parts: parsePlan(s.kind, s.blocks, s.fixes, s.assets) } });
  if (s.kind !== "worksheet") return { error: errorText(NO, c.t) };
  const { data: links, error } = await c.supabase.from("material_links").select("worksheet_id, key_id, key_at").eq("worksheet_id", id);
  if (error) return { error: errorText(error, c.t) };
  const keys = links.length ? ((await c.supabase.from("material_sections").select("id, kind, blocks, fixes").in("id", links.map((l) => l.key_id))).data ?? []) : [];
  // Without a stored link no answer is guessed: the teacher fills it in.
  const sheet = fromWorksheet({ no: s.lesson_no ?? 0, title: s.lesson_title }, s, keys as BankSection[], links as AnswerLink[]);
  if (!sheet.questions.length) return { error: c.t("Phiếu gốc không chia thành từng bài tập nên chưa tách được câu hỏi.", "The original worksheet is not divided into exercises, so it could not be split into questions.") };
  return addDoc(c, { ...base, title: `${nameOf(s)}: Worksheet`, content: sheet });
}

export async function duplicateDoc(id: string): Promise<Result> {
  const c = await staff();
  const { data: d } = await c.supabase.from("teacher_docs").select("kind, title, grade, content, section_id, copied, source_label, ai, spec").eq("id", id).maybeSingle();
  return d ? addDoc(c, { ...d, title: `${d.title} (${c.t("bản sao", "copy")})` }) : { error: errorText(NO, c.t) };
}

const blankDoc = z.object({ kind: z.enum(["lesson_plan", "segment_plan", "worksheet"]), title: z.string().trim().min(1, "required").max(300), grade: z.coerce.number().int().min(6).max(9) });
export async function newDoc(data: FormData): Promise<Result> {
  const c = await staff();
  const p = blankDoc.safeParse(Object.fromEntries(data));
  if (!p.success) return invalid(c.t, p.error);
  return addDoc(c, { ...p.data, content: isPlan(p.data.kind) ? { parts: template(p.data.kind) } : { intro: "", questions: [] } });
}

const cell = z.string().max(20000);
const piece = z.union([z.object({ text: z.string().max(50000) }), z.object({ rows: z.array(z.array(cell).min(1).max(12)).min(1).max(100) })]);
const planParts = z.array(z.object({ key: z.string().max(60), title: z.string().trim().min(1, "required").max(300), pieces: z.array(piece).max(60) })).max(60);
const ACTIVITY = /^activity\d+(_\d+)?$/;

/** Text changes freely; the parts of the original structure stay, in their order. Only activities may be added or removed. */
export async function saveDoc(id: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const title = z.string().trim().min(1, "required").max(300).safeParse(data.get("title"));
  if (!title.success) return invalid(t, title.error);
  const { data: d } = await supabase.from("teacher_docs").select("kind, content").eq("id", id).maybeSingle();
  if (!d) return { error: errorText(NO, t) };
  let content: object;
  if (isPlan(d.kind)) {
    const p = planParts.safeParse(parse(data.get("content")));
    if (!p.success) return invalid(t, p.error);
    const old = (d.content as { parts: PlanPart[] }).parts;
    const fixed = (keys: { key: string }[]) => keys.filter((x) => !ACTIVITY.test(x.key)).map((x) => x.key).join();
    if (fixed(old) !== fixed(p.data) || new Set(p.data.map((x) => x.key)).size !== p.data.length) return invalid(t);
    const by = new Map(old.map((x) => [x.key, x]));
    const group = by.get("investigation")?.group ?? "";
    content = { parts: p.data.map((x): PlanPart => ({ ...x, group: by.get(x.key)?.group ?? group, minutes: minutesIn(x.title) })) };
  } else {
    const p = Sheet.safeParse(parse(data.get("content")));
    if (!p.success) {
      const n = p.error.issues[0].path[0] === "questions" ? Number(p.error.issues[0].path[1]) + 1 : 0;
      return { error: n ? t(`Câu ${n} chưa đủ đề bài hoặc đáp án không đúng với loại câu hỏi.`, `Question ${n} has no text, or its answer does not fit the question type.`) : invalid(t).error };
    }
    content = { ...p.data, questions: keepOrigin((d.content as SheetContent).questions, p.data.questions) };
  }
  const { data: rows, error } = await supabase.from("teacher_docs").update({ title: title.data, content }).eq("id", id).select("updated_at");
  if (error || !rows.length) return { error: errorText(error ?? NO, t) };
  revalidatePath(`/teacher/docs/${id}`);
  if (data.get("approve") && !isPlan(d.kind)) {
    const { error: no } = await supabase.rpc("approve_sheet", { p_doc: id, p_seen: rows[0].updated_at });
    if (no) return { error: `${t("Đã lưu nhưng chưa duyệt.", "Saved, but not approved.")} ${errorText(no, t)}` };
    return { ok: t("Đã lưu và duyệt. Phiếu sẵn sàng để giao.", "Saved and approved. It is ready to be set.") };
  }
  return { ok: t("Đã lưu bản của tôi. Tài liệu gốc không thay đổi.", "Your copy is saved. The original is unchanged.") };
}

const ZONE = { teacher_docs: "/teacher/docs", teach_log: "/teacher/log" } as const;
export async function removeOwn(table: keyof typeof ZONE, id: string): Promise<Result> {
  const { supabase, t } = await staff();
  if (!Object.hasOwn(ZONE, table)) return { error: errorText(NO, t) };
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error || !data.length) return { error: errorText(error ?? NO, t) };
  if (table === "teacher_docs") await supabase.from("favourites").delete().eq("kind", "doc").eq("ref", id);
  revalidatePath(ZONE[table]);
  redirect(ZONE[table]);
}

// ---------- AI: drafts into the teacher's own copies ----------
const aiError = (e: unknown, t: C["t"]): Result => ({ error: errorText({ message: e instanceof Error ? e.message : "" }, t) });
const planAsk = z.object({ kind: z.enum(["lesson_plan", "segment_plan"]), lesson: z.string().min(1, "required").max(300), minutes: z.coerce.number().int().min(5).max(180), request: z.string().trim().max(3000) });
export async function aiPlan(data: FormData): Promise<Result> {
  const c = await staff();
  if (!aiReady()) return aiError(new Error("AI_OFF"), c.t);
  const p = planAsk.safeParse(Object.fromEntries(data));
  if (!p.success) return invalid(c.t, p.error);
  const lesson = await lessonFor(c, p.data.lesson);
  if (!lesson) return invalid(c.t);
  let draft;
  try { draft = await draftPlan(p.data.kind, { grade: lesson.grade, title: lesson.title }, p.data.request, p.data.minutes, lessonMaterial(lesson.list)); } catch (e) { return aiError(e, c.t); }
  return addDoc(c, { kind: p.data.kind, title: draft.title, grade: lesson.grade, ai: true, source_label: lesson.label, content: { parts: draft.parts } });
}

export async function aiPart(id: string, key: string, parts: PlanPart[], request: string): Promise<{ pieces?: Piece[]; error?: string }> {
  const c = await staff();
  if (!aiReady()) return aiError(new Error("AI_OFF"), c.t);
  const now = planParts.safeParse(parts);
  const { data: d } = await c.supabase.from("teacher_docs").select("title, grade, kind").eq("id", id).maybeSingle();
  const part = now.success && d && isPlan(d.kind) && (now.data as PlanPart[]).find((p) => p.key === key);
  if (!part || !d || !request.trim()) return invalid(c.t);
  try {
    return { pieces: await draftPart({ title: d.title, grade: d.grade }, { title: part.title, text: partText(part) }, request.slice(0, 3000), parts.filter((p) => p.key !== key).map((p) => `${p.title}\n${partText(p)}`).join("\n\n")) };
  } catch (e) { return aiError(e, c.t); }
}

// ---------- class tasks ----------
const task = z.object({ class_id: z.uuid("required"), lesson_id: optional.optional(), step: z.union([z.literal("").transform(() => null), z.enum(STEPS)]).optional(), doc_id: optional.optional(), note: z.string().trim().max(2000), due_at: z.union([z.literal("").transform(() => null), z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/).transform(fromLocalInput)]) });
export async function assignTask(data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const p = task.safeParse(Object.fromEntries(data));
  if (!p.success) return invalid(t, p.error);
  const { data: id, error } = await supabase.rpc("assign_task", { p: p.data });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/teacher/classes/${p.data.class_id}`);
  redirect(`/teacher/tasks/${id}`);
}
export async function removeTask(id: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data, error } = await supabase.from("assignments").delete().eq("id", id).select("class_id");
  if (error || !data.length) return { error: errorText(error ?? NO, t) };
  revalidatePath(`/teacher/classes/${data[0].class_id}`);
  redirect(`/teacher/classes/${data[0].class_id}`);
}
export async function commentWork(taskId: string, studentId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: rows, error } = await supabase.from("assignment_work").update({ feedback: String(data.get("feedback") ?? "").trim().slice(0, 2000) }).eq("assignment_id", taskId).eq("student_id", studentId).select("student_id");
  if (error || !rows.length) return { error: errorText(error ?? NO, t) };
  revalidatePath(`/teacher/tasks/${taskId}`);
  return { ok: t("Đã gửi nhận xét.", "Comment sent.") };
}
export async function reopenWork(taskId: string, studentId: string): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: rows, error } = await supabase.from("assignment_work").delete().eq("assignment_id", taskId).eq("student_id", studentId).select("student_id");
  if (error || !rows.length) return { error: errorText(error ?? NO, t) };
  revalidatePath(`/teacher/tasks/${taskId}`);
  return {};
}
export async function submitTask(id: string, answers: Record<string, string>): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const p = z.record(z.string().regex(/^\d{1,2}$/), z.string().max(5000)).safeParse(answers);
  if (!uuid.safeParse(id).success || !p.success) return invalid(t);
  const { error } = await supabase.rpc("submit_task", { p_assignment: id, p_responses: p.data });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/tasks/${id}`);
  return {};
}

// ---------- teaching record ----------
export type LogStep = { key: string; title: string; planned: number | null; done: boolean; minutes: number | null; note: string };
export type LogAnswer = { q: string; a: string };
const day = z.string().regex(/^\d{4}-\d\d-\d\d$/);
export async function startTeaching(data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const p = z.object({ section_id: optional, doc_id: optional, class_id: optional, taught_on: day }).safeParse(Object.fromEntries(data));
  if (!p.success) return invalid(t, p.error);
  let plan: { title: string; grade: number; parts: PlanPart[] } | null = null;
  if (p.data.doc_id) {
    const { data: d } = await supabase.from("teacher_docs").select("title, grade, kind, content").eq("id", p.data.doc_id).maybeSingle();
    if (d && isPlan(d.kind)) plan = { title: d.title, grade: d.grade, parts: (d.content as { parts: PlanPart[] }).parts };
  } else if (p.data.section_id) {
    const s = await section(supabase, p.data.section_id);
    if (s && isPlan(s.kind)) plan = { title: nameOf(s), grade: s.grade, parts: parsePlan(s.kind, s.blocks, s.fixes) };
  }
  if (!plan) return { error: errorText(NO, t) };
  const main = taught(plan.parts);
  const steps = (main.length ? main : plan.parts).map((x): LogStep => ({ key: x.key, title: x.title, planned: x.minutes ?? null, done: false, minutes: null, note: "" }));
  const { data: row, error } = await supabase.from("teach_log").insert({ ...p.data, title: plan.title.slice(0, 300), grade: plan.grade, steps, reflection: reflectionQuestions(plan.parts).map((q): LogAnswer => ({ q, a: "" })) }).select("id").single();
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/log");
  redirect(`/teacher/log/${row.id}`);
}

export async function saveTeaching(id: string, data: FormData): Promise<Result> {
  const { supabase, t } = await staff();
  const { data: row } = await supabase.from("teach_log").select("steps, reflection, finished_at").eq("id", id).maybeSingle();
  const p = z.object({ notes: z.string().trim().max(5000), class_id: optional, taught_on: day }).safeParse(Object.fromEntries(data));
  if (!row) return { error: errorText(NO, t) };
  if (!p.success) return invalid(t, p.error);
  const str = (k: string, max: number) => String(data.get(k) ?? "").trim().slice(0, max);
  const minutes = (k: string) => { const n = Number(str(k, 4)); return Number.isInteger(n) && n > 0 && n <= 300 ? n : null; };
  const steps = (row.steps as LogStep[]).map((s, i): LogStep => ({ ...s, done: data.get(`done${i}`) === "on", minutes: minutes(`minutes${i}`), note: str(`note${i}`, 1000) }));
  const reflection = (row.reflection as LogAnswer[]).map((r, i): LogAnswer => ({ q: r.q, a: str(`a${i}`, 3000) }));
  const finished = data.get("finished") === "on";
  const { error } = await supabase.from("teach_log").update({ ...p.data, steps, reflection, finished_at: finished ? (row.finished_at ?? new Date().toISOString()) : null }).eq("id", id);
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/log");
  revalidatePath(`/teacher/log/${id}`);
  return { ok: finished ? t("Đã lưu và đánh dấu hoàn thành tiết dạy.", "Saved and marked as finished.") : t("Đã lưu tiến trình.", "Progress saved.") };
}
