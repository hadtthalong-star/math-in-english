"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { errorText } from "@/lib/errors";
import { STEPS, type Step } from "@/lib/lesson/steps";

export type Checked = { correct: boolean | null; step_done?: boolean; mistake?: string | null; note?: string | null; answer?: string; explanation_en?: string; explanation_vi?: string };

export async function checkItem(id: string, response: string, options: { reveal?: boolean; self?: boolean }): Promise<{ error?: string; result?: Checked }> {
  const { supabase, t } = await ctx("student");
  const { data, error } = await supabase.rpc("check_item", { p_item: id, p_response: response, p_reveal: options.reveal ?? false, p_self: options.self ?? null });
  return error ? { error: errorText(error, t) } : { result: data as Checked };
}

export async function finishStep(lessonId: string, step: Step, next: Step | null): Promise<Result> {
  const { supabase, t } = await ctx("student");
  if (!z.uuid().safeParse(lessonId).success || !STEPS.includes(step) || (next && !STEPS.includes(next))) return invalid(t);
  const { error } = await supabase.rpc("finish_step", { p_lesson: lessonId, p_step: step });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/lessons", "layout");
  if (next) redirect(`/lessons/${lessonId}?step=${next}`);
  const { data } = await supabase.from("lessons").select("topic:topics(id, grade)").eq("id", lessonId).single();
  const topic = data?.topic as unknown as { id: string; grade: number } | undefined;
  redirect(topic ? `/lessons?grade=${topic.grade}&chapter=${topic.id}` : "/lessons");
}

export async function saveWriting(lessonId: string, ref: string, content: string): Promise<Result> {
  const { supabase, t, user } = await ctx("student");
  const row = { content: content.slice(0, 5000) };
  const { data, error } = await supabase.from("lesson_writing").update({ ...row, updated_at: new Date().toISOString() }).eq("student_id", user.id).eq("lesson_id", lessonId).eq("ref", ref).select("ref");
  const failed = error ?? (data?.length ? null : (await supabase.from("lesson_writing").insert({ lesson_id: lessonId, ref, ...row })).error);
  return failed ? { error: errorText(failed, t) } : { ok: t("Đã lưu.", "Saved.") };
}

export async function startLessonTest(lessonId: string): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const { error } = await supabase.rpc("start_lesson_test", { p_lesson: lessonId });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/lessons/${lessonId}`);
  return {};
}

export async function submitLessonTest(attemptId: string, lessonId: string, answers: Record<string, string>): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const parsed = z.record(z.uuid(), z.string().max(200)).safeParse(answers);
  if (!parsed.success || !z.uuid().safeParse(lessonId).success) return invalid(t);
  const { error } = await supabase.rpc("submit_lesson_test", { p_attempt: attemptId, p_responses: parsed.data });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/lessons", "layout");
  redirect(`/lessons/${lessonId}?step=test&attempt=${attemptId}`);
}
