"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { errorText } from "@/lib/errors";

export async function joinClass(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const { error } = await supabase.rpc("join_class", { p_code: String(data.get("code")) });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/student");
  return { ok: t("Đã vào lớp.", "You joined the class.") };
}

type Checked = { correct: boolean; answer: string; explanation_en: string; explanation_vi: string };

export async function checkPractice(questionId: string, response: string): Promise<{ error?: string; result?: Checked }> {
  const { supabase, t } = await ctx("student");
  const { data, error } = await supabase.rpc("check_practice", { p_question: questionId, p_response: response }).single();
  return error ? { error: errorText(error, t) } : { result: data as Checked };
}

export async function startTest(testId: string): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const { data, error } = await supabase.rpc("start_attempt", { p_test: testId });
  if (error) return { error: errorText(error, t) };
  redirect(`/tests/attempt/${data}`);
}

export async function saveAnswer(attemptId: string, questionId: string, response: string): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const { error } = await supabase.rpc("save_answer", {
    p_attempt: attemptId,
    p_question: questionId,
    p_response: response,
  });
  return error ? { error: errorText(error, t) } : {};
}

export async function submitTest(attemptId: string): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const { error } = await supabase.rpc("submit_attempt", { p_attempt: attemptId });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/tests/attempt/${attemptId}`);
  return {};
}

const parseList = (s: unknown): unknown => { try { return JSON.parse(String(s ?? "[]")); } catch { return null; } };
const submission = z.object({
  project: z.uuid(),
  content: z.string().trim().max(20000),
  link: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "https" }).max(500)]),
  files: z.array(z.object({ path: z.string().max(300), name: z.string().trim().min(1).max(200) })).max(5),
});

export async function submitProject(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("student");
  const parsed = submission.safeParse({ ...Object.fromEntries(data), files: parseList(data.get("files")) });
  if (!parsed.success) return invalid(t, parsed.error);
  const { project, content, link, files } = parsed.data;
  const { error } = await supabase.rpc("submit_project", {
    p_project: project,
    p_content: content,
    p_link: link || null,
    p_files: files,
  });
  if (error) return { error: errorText(error, t) };
  revalidatePath(`/projects/${project}`);
  return { ok: t("Đã nộp bài.", "Your work is submitted.") };
}
