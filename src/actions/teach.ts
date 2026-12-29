"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { errorText } from "@/lib/errors";
import { fromLocalInput } from "@/lib/lang";
import { drawQuestions, loadSource, searchQuestions, type BankQuestion, type Filter } from "@/lib/teach/test-bank";
import { KINDS, SKILL_SHORT, SKILLS } from "@/lib/tests";
import type { Skill } from "@/lib/types";

const text = (max: number) => z.string().trim().max(max);
const need = (max: number) => text(max).min(1, "required");
const grade = z.coerce.number().int().min(6).max(9);
const optionalId = z.union([z.literal("").transform(() => null), z.uuid()]);
const flag = z.literal("on").optional().transform(Boolean);
const when = z.union([z.literal("").transform(() => null), z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/).transform(fromLocalInput)]);

/** A hidden input holding JSON written by a client-side list editor. */
const json = <S extends z.ZodType>(schema: S) =>
  z.string().transform((s, c) => {
    try {
      return JSON.parse(s) as unknown;
    } catch {
      c.addIssue({ code: "custom" });
      return z.NEVER;
    }
  }).pipe(schema);

// No 0/O/1/I/L, so codes survive being read off a whiteboard.
const newCode = () => Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("");

const classSchema = z.object({
  id: optionalId,
  name: need(80),
  grade,
  school_year: z.string().trim().regex(/^\d{4}-\d{4}$/),
  teacher_id: z.uuid().optional(),
});

export async function saveClass(data: FormData): Promise<Result> {
  const { supabase, t, user } = await ctx("teacher", "admin");
  const parsed = classSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, teacher_id, ...row } = parsed.data;
  if (id) {
    const { data: rows, error } = await supabase
      .from("classes")
      .update(teacher_id && user.role === "admin" ? { ...row, teacher_id } : row)
      .eq("id", id)
      .select("id");
    if (error || !rows.length) return { error: errorText(error ?? { message: "NOT_ALLOWED" }, t) };
    revalidatePath(`/teacher/classes/${id}`);
    return { ok: t("Đã lưu.", "Saved.") };
  }
  const { data: created, error } = await supabase
    .from("classes")
    .insert({ ...row, teacher_id: user.id, join_code: newCode() })
    .select("id")
    .single();
  if (error) return { error: errorText(error, t) };
  redirect(`/teacher/classes/${created.id}`);
}

/** Stops an old or leaked code from working; students already in the class stay. */
export async function renewCode(classId: string): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const { data, error } = await supabase.from("classes").update({ join_code: newCode() }).eq("id", classId).select("id");
  if (error || !data.length) return { error: errorText(error ?? { message: "NOT_ALLOWED" }, t) };
  revalidatePath(`/teacher/classes/${classId}`);
  return { ok: t("Đã đổi mã. Mã cũ không còn dùng được.", "Code changed. The old one no longer works.") };
}

export async function removeStudent(classId: string, studentId: string): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const { error } = await supabase.from("enrollments").delete().match({ class_id: classId, student_id: studentId });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/teacher/classes/${classId}`);
  return {};
}

const DELETABLE = {
  classes: "/teacher",
  lessons: "/lessons",
  questions: "/teacher/questions",
  tests: "/teacher/tests",
  projects: "/teacher/projects",
} as const;

export async function removeItem(table: keyof typeof DELETABLE, id: string): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  if (!Object.hasOwn(DELETABLE, table)) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error || !data.length) return { error: errorText(error ?? { message: "NOT_ALLOWED" }, t) };
  revalidatePath(DELETABLE[table]);
  redirect(DELETABLE[table]);
}

const lessonSchema = z.object({
  id: optionalId,
  topic_id: z.uuid(),
  title_en: need(200),
  title_vi: need(200),
  content_en: text(50000),
  content_vi: text(50000),
  video_url: z.union([z.literal("").transform(() => null), z.url({ protocol: /^https$/, error: "https" }).max(500)]),
  position: z.coerce.number().int().min(0).max(999),
  published: flag,
  vocab: json(z.array(z.object({ term_en: need(120), ipa: text(120), meaning_vi: need(200), example_en: text(300) })).max(60)),
});

export async function saveLesson(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const parsed = lessonSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, vocab, ...p } = parsed.data;
  const { data: saved, error } = await supabase.rpc("save_lesson", { p_id: id, p, p_vocab: vocab });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/lessons", "layout");
  if (!id) redirect(`/teacher/lessons/${saved}`);
  return { ok: t("Đã lưu bài học.", "Lesson saved.") };
}

const questionSchema = z.object({
  id: optionalId,
  topic_id: z.uuid(),
  lesson_id: optionalId,
  type: z.enum(["mcq", "truefalse", "numeric", "text", "open"]),
  skill: z.enum(SKILLS),
  unit: text(40).default(""),
  prompt_en: need(6000),
  prompt_vi: text(6000),
  options: json(z.array(need(500)).max(6)),
  answer: text(5000),
  explanation_en: text(3000),
  explanation_vi: text(3000),
  difficulty: z.coerce.number().int().min(1).max(3),
  practice: flag,
});

export async function saveQuestion(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const parsed = questionSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, ...p } = parsed.data;
  const { data: saved, error } = await supabase.rpc("save_question", { p_id: id, p });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/questions", "layout");
  if (!id) redirect(`/teacher/questions/${saved}`);
  return { ok: t("Đã lưu câu hỏi.", "Question saved.") };
}

const testSchema = z
  .object({
    id: optionalId,
    title_en: need(200),
    title_vi: need(200),
    kind: z.enum(KINDS),
    grade,
    topic_id: optionalId,
    lesson_id: optionalId,
    class_id: optionalId,
    duration_minutes: z.coerce.number().int().min(1).max(180),
    max_attempts: z.coerce.number().int().min(1).max(20),
    show_answers: flag,
    opens_at: when,
    closes_at: when,
    published: flag,
    questions: json(z.array(z.object({ id: z.uuid(), points: z.number().positive().max(100) })).max(100).nullable()),
  })
  .refine((v) => !v.opens_at || !v.closes_at || v.closes_at > v.opens_at, "dates");

export async function saveTest(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const parsed = testSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, questions, ...p } = parsed.data;
  const { data: saved, error } = await supabase.rpc("save_test", { p_id: id, p, p_questions: questions });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/tests", "layout");
  if (!id) redirect(`/teacher/tests/${saved}`);
  return { ok: t("Đã lưu bài kiểm tra.", "Test saved.") };
}

const projectSchema = z.object({
  id: optionalId,
  title_en: need(200),
  title_vi: need(200),
  brief_en: text(20000),
  brief_vi: text(20000),
  grade,
  class_id: optionalId,
  due_at: when,
  published: flag,
  team: flag,
  content: json(z.array(z.object({ key: z.string().max(60), title: need(300), pieces: z.array(z.union([z.object({ text: z.string().max(50000) }), z.object({ rows: z.array(z.array(z.string().max(20000)).min(1).max(12)).min(1).max(100) })])).max(60) })).max(20)),
  rubric: json(z.array(z.object({ en: need(500), vi: text(500), max: z.number().positive().max(100) })).min(1).max(12)),
});

export async function saveProject(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const parsed = projectSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, content, ...p } = parsed.data;
  if (p.team && !p.class_id) return { error: t("Làm theo nhóm cần giao cho một lớp cụ thể.", "Group work has to be set for one class.") };
  // A project written from scratch may leave sections empty; those are not kept.
  const row = { ...p, parts: content.filter((x) => x.pieces.some((y) => ("text" in y ? y.text.trim() : y.rows.flat().some((c) => c.trim())))) };
  const { data: rows, error } = id
    ? await supabase.from("projects").update(row).eq("id", id).select("id")
    : await supabase.from("projects").insert(row).select("id");
  if (error || !rows.length) return { error: errorText(error ?? { message: "NOT_ALLOWED" }, t) };
  revalidatePath("/teacher/projects", "layout");
  if (!id) redirect(`/teacher/projects/${rows[0].id}`);
  return { ok: t("Đã lưu dự án.", "Project saved.") };
}

export async function gradeSubmission(submissionId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const raw = data.getAll("score").map(String);
  const scores = raw.map(Number);
  if (raw.some((s) => !s.trim()) || scores.some(Number.isNaN)) return invalid(t);
  const { error } = await supabase.rpc("grade_submission", {
    p_submission: submissionId,
    p_scores: scores,
    p_feedback: String(data.get("feedback") ?? "").slice(0, 5000),
  });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/projects", "layout");
  return { ok: t("Đã lưu điểm.", "Grade saved.") };
}

// ---------- Test Center ----------
const bankFilter = z.object({ grade, topic: z.union([z.literal(""), z.uuid()]), lesson: z.union([z.literal(""), z.uuid()]), skill: z.enum(["", ...SKILLS]), type: z.enum(["", "mcq", "truefalse", "numeric", "text", "open"]), q: z.string().max(200) });
type Found = { rows?: BankQuestion[]; total?: number; error?: string };

export async function findQuestions(f: Filter): Promise<Found> {
  const { supabase, t } = await ctx("teacher", "admin");
  const p = bankFilter.safeParse(f);
  return p.success ? searchQuestions(supabase, p.data, 60) : { error: invalid(t).error };
}

export async function drawForTest(f: Filter, want: Record<Skill, number>, not: string[]): Promise<Found> {
  const { supabase, t } = await ctx("teacher", "admin");
  const n = z.number().int().min(0).max(50);
  const p = z.object({ f: bankFilter, want: z.object({ word: n, sentence: n, paragraph: n, math: n }), not: z.array(z.uuid()).max(200) }).safeParse({ f, want, not });
  if (!p.success) return { error: invalid(t).error };
  const { rows, short } = await drawQuestions(supabase, p.data.f, p.data.want, p.data.not);
  return { rows, error: short.length ? t(`Ngân hàng chưa đủ câu cho: ${short.map((s) => SKILL_SHORT[s]).join(", ")}. Đã lấy hết số câu hiện có.`, `Not enough questions for: ${short.map((s) => SKILL_SHORT[s]).join(", ")}. Everything available was added.`) : undefined };
}

/** Takes chosen questions of the original into the bank. The text is read again on the server, not from the browser. */
export async function addFromSource(lessonId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const chosen = new Set(data.getAll("pick").map(String));
  if (!z.uuid().safeParse(lessonId).success || !chosen.size) return { error: t("Hãy chọn ít nhất một câu.", "Choose at least one question.") };
  const source = await loadSource(supabase, lessonId, t);
  const items = source?.items.filter((q) => !q.have && chosen.has(`${q.section_id}|${q.key}`)) ?? [];
  if (!items.length) return { error: errorText({ message: "SOURCE_CLOSED" }, t) };
  const { data: n, error } = await supabase.rpc("add_source_questions", { p_lesson: lessonId, p_label: source!.label, p_items: items });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/questions", "layout");
  return { ok: t(`Đã thêm ${n} câu vào ngân hàng.`, `${n} questions added to the bank.`) };
}

/** A draft with the same questions for another class; dates are left empty. */
export async function copyTest(testId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const cls = z.uuid().safeParse(data.get("class_id"));
  if (!cls.success) return invalid(t);
  const { data: x } = await supabase.from("tests").select("title_en, title_vi, kind, topic_id, lesson_id, grade, duration_minutes, max_attempts, show_answers, test_questions(question_id, points, position)").eq("id", testId).order("position", { referencedTable: "test_questions" }).maybeSingle();
  if (!x) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  const { test_questions: list, ...p } = x;
  const { data: id, error } = await supabase.rpc("save_test", { p_id: null, p: { ...p, class_id: cls.data, published: false }, p_questions: list.map((q) => ({ id: q.question_id, points: q.points })) });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/tests");
  redirect(`/teacher/tests/${id}`);
}

/** Marks for written answers. Boxes left empty stay waiting. */
export async function markAttempt(attemptId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const marks = [...data.entries()].flatMap(([k, v]) => {
    const id = k.match(/^points:(.+)$/)?.[1];
    return id && String(v).trim() ? [{ question_id: id, points: Number(v), comment: String(data.get(`comment:${id}`) ?? "").slice(0, 2000) }] : [];
  });
  if (!marks.length || marks.some((m) => Number.isNaN(m.points) || !z.uuid().safeParse(m.question_id).success)) return { error: t("Hãy nhập điểm cho ít nhất một câu.", "Enter marks for at least one answer.") };
  const { error } = await supabase.rpc("mark_attempt", { p_attempt: attemptId, p_marks: marks });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/tests/attempt/${attemptId}`);
  revalidatePath("/teacher", "layout");
  return { ok: t("Đã lưu điểm.", "Marks saved.") };
}

// ---------- project groups ----------
export async function saveGroups(projectId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const p = json(z.array(z.object({ id: z.uuid().nullable(), name: need(80), members: z.array(z.uuid()).max(60) })).max(40)).safeParse(data.get("groups"));
  if (!p.success) return invalid(t, p.error);
  const { error } = await supabase.rpc("save_groups", { p_project: projectId, p_groups: p.data });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/teacher/projects/${projectId}`);
  return { ok: t("Đã lưu nhóm.", "Groups saved.") };
}

export async function copyProject(projectId: string, data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("teacher", "admin");
  const cls = z.uuid().safeParse(data.get("class_id"));
  if (!cls.success) return invalid(t);
  const { data: x } = await supabase.from("projects").select("title_en, title_vi, brief_en, brief_vi, grade, rubric, parts, section_id, source_label, team").eq("id", projectId).maybeSingle();
  if (!x) return { error: errorText({ message: "NOT_ALLOWED" }, t) };
  const { data: row, error } = await supabase.from("projects").insert({ ...x, class_id: cls.data, published: false }).select("id").single();
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/projects");
  redirect(`/teacher/projects/${row.id}`);
}
