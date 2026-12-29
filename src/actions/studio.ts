"use server";

import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { errorText } from "@/lib/errors";
import { readDocx } from "@/lib/import/docx";
import { countPages } from "@/lib/import/ocr";
import { paras } from "@/lib/import/text";
import { suggestItems } from "@/lib/lesson/ai";
import { convertSheet, draftSheet, lessonMaterial, type Picture } from "@/lib/teach/ai";
import { wordsOf } from "@/lib/teach/bank";
import { addDoc, lessonFor, type C } from "@/lib/teach/docs";
import { imageTokens, toPieces } from "@/lib/teach/plan";
import { pickQuestions } from "@/lib/teach/sheet";
import type { SheetQuestion } from "@/lib/teach/slides";
import { SpecForm } from "@/lib/teach/spec";
import { SHEETS, type StoredSpec } from "@/lib/teach/studio";
import { approvedExercises } from "@/lib/teach/studio-load";

const failed = (e: unknown, t: C["t"]): Result => ({ error: errorText({ message: e instanceof Error ? e.message : "" }, t) });
const MAX_TEXT = 30000, MAX_PAGES = 10;
type Source = Parameters<typeof convertSheet>[0];

/** The file of a teacher, ready for AI. Word files are read here; only scans and photos are sent as they are. */
async function openFile(c: C, path: string) {
  const [, id, ext] = path.match(/^sheets\/([0-9a-f-]{36})\/[0-9a-f-]{36}\.(pdf|docx|png|jpg|gif)$/) ?? [];
  if (id !== c.user.id) throw new Error("NOT_ALLOWED");
  const { data } = await c.supabase.storage.from("sheets").download(path);
  if (!data) throw new Error("BAD_FILE");
  const bytes = new Uint8Array(await data.arrayBuffer());
  return { id, ext, bytes, sum: createHash("sha256").update(bytes).digest("hex") };
}
async function readFile(c: C, { id, ext, bytes }: Awaited<ReturnType<typeof openFile>>): Promise<Source> {
  if (ext === "pdf") {
    if ((await countPages(bytes)) > MAX_PAGES) throw new Error("SHEET_LONG");
    return { files: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(bytes).toString("base64") } }] };
  }
  if (ext !== "docx") return { files: [{ type: "image", source: { type: "base64", media_type: ext === "jpg" ? "image/jpeg" : `image/${ext as "png" | "gif"}`, data: Buffer.from(bytes).toString("base64") } }] };
  const doc = readDocx(bytes);
  const pictures: Picture[] = [], assets: string[] = [];
  for (const run of paras(doc.blocks).flatMap((p) => p.runs)) {
    const file = run.t === "i" && !run.eq && doc.media.get(run.name);
    if (!file || run.t !== "i" || pictures.length >= 40) continue;
    const name = `${randomUUID()}.${file.mime.replace("image/", "").replace("svg+xml", "svg").replace("jpeg", "jpg")}`;
    const to = `sheets/${id}/${name}`;
    const { error } = await c.supabase.storage.from("sheets").upload(to, file.data, { contentType: file.mime });
    if (error) throw new Error("SAVE_FAILED");
    run.name = name;
    assets.push(to);
    const small = file.data.length < 3_000_000 && file.mime !== "image/svg+xml";
    pictures.push({ token: imageTokens([{ k: "p", at: "", runs: [run] }], assets)[0], ...(small && { data: Buffer.from(file.data).toString("base64"), mime: file.mime as Picture["mime"] }) });
  }
  const text = toPieces(doc.blocks, {}, assets).map((p) => ("text" in p ? p.text : p.rows.map((r) => r.join(" | ")).join("\n"))).join("\n");
  if (pictures.reduce((s, p) => s.replaceAll(p.token, ""), text).length > MAX_TEXT) throw new Error("SHEET_LONG");
  if (!text.trim()) throw new Error("SHEET_EMPTY");
  return { text, pictures };
}

export async function createSheet(data: FormData): Promise<Result> {
  const c = await ctx("teacher", "admin");
  const list = (k: string) => data.getAll(k).map(String);
  const extra = String(data.get("goal_more") ?? "").trim().slice(0, 500);
  const p = SpecForm.safeParse({ ...Object.fromEntries(data), levels: list("levels"), types: list("types"), goals: [...list("goals"), ...(extra ? [extra] : [])] });
  if (!p.success) {
    const field = p.error.issues[0].path[0];
    return field === "types" || field === "levels" ? { error: c.t("Hãy chọn ít nhất một loại câu hỏi và một mức ngôn ngữ.", "Choose at least one question type and one language level.") } : invalid(c.t, p.error);
  }
  const spec = p.data;
  const picks = new Set(list("pick"));
  const lesson = spec.lesson ? await lessonFor(c, spec.lesson, true) : null;
  if (lesson && lesson.grade !== spec.grade) return invalid(c.t);
  if (spec.mode !== "convert" && !lesson) return failed(new Error("NOT_READY"), c.t);
  const kind = SHEETS[spec.sheet][1];
  const base = { kind: "worksheet", grade: spec.grade, source_label: lesson?.label ?? "" };

  if (spec.mode === "source") {
    const all = await approvedExercises(c.supabase, lesson!.list);
    const questions = pickQuestions(all.questions, picks);
    if (!questions.length) return { error: c.t("Hãy chọn ít nhất một bài tập.", "Choose at least one exercise.") };
    return addDoc(c, { ...base, title: `${lesson!.title}: ${kind}`, content: { intro: all.intro.slice(0, 5000), questions: questions.slice(0, 60), lang: spec.lang, drawings: {} }, spec: { ...spec, count: undefined, maths: undefined, english: undefined, levels: undefined, types: undefined } });
  }

  if (!aiReady()) return failed(new Error("AI_OFF"), c.t);
  const pasted = String(data.get("text") ?? "").trim(), path = String(data.get("file") ?? "");
  const again = data.get("again") === "on";
  // The same request is answered from what is stored, unless the teacher asks for another version.
  const known = async (ask: string) => (again ? null : (await c.supabase.from("teacher_docs").select("id").eq("owner_id", c.user.id).eq("spec->>ask", ask).order("created_at", { ascending: false }).limit(1).maybeSingle()).data);
  const hash = (...x: unknown[]) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
  let row: Parameters<typeof addDoc>[1], same: { id: string } | null = null;
  try {
    if (spec.mode === "similar") {
      const { questions: all } = await approvedExercises(c.supabase, lesson!.list);
      const models = all.filter((q) => picks.has(q.key!));
      const material = lessonMaterial(lesson!.list);
      const ask = hash(spec, models.map((q) => q.key), material);
      same = await known(ask);
      if (!same) {
        const draft = await draftSheet({ grade: lesson!.grade, title: lesson!.title }, spec, material, models);
        row = { ...base, title: `${lesson!.title}: ${kind}`, ai: true, content: { ...draft, lang: spec.lang, drawings: {} }, spec: { ...spec, ask } };
      }
    } else {
      if (!path && !pasted) return failed(new Error("SHEET_EMPTY"), c.t);
      if (pasted.length > MAX_TEXT) return failed(new Error("SHEET_LONG"), c.t);
      const file = path ? await openFile(c, path) : null;
      const ask = hash("convert", file?.sum ?? pasted, spec.grade, spec.lesson, spec.english, spec.request);
      same = await known(ask);
      if (!same) {
        const words = (lesson?.list ?? []).filter((s) => s.kind === "vocabulary").flatMap(wordsOf).map((w) => ({ en: w.term_en, vi: w.meaning_vi })).slice(0, 80);
        const { missing, title, ...draft } = await convertSheet(file ? await readFile(c, file) : { text: pasted }, { grade: spec.grade, lesson: lesson?.title ?? "", english: spec.english, request: spec.request }, words);
        const stored: StoredSpec = { mode: "convert", grade: spec.grade, lesson: spec.lesson, sheet: spec.sheet, english: spec.english, lang: spec.lang, ask, missing, file: String(data.get("file_name") ?? "").slice(0, 200) };
        row = { ...base, title: title || `${lesson?.title ?? "Worksheet"}: ${kind}`, ai: true, content: { ...draft, lang: spec.lang, drawings: {} }, spec: stored };
      }
    }
  } catch (e) { return failed(e, c.t); }
  // The original is no longer needed: its text stays beside every question.
  if (path) await c.supabase.storage.from("sheets").remove([path]);
  if (same) redirect(`/teacher/docs/${same.id}?same=1`);
  return addDoc(c, row!);
}

const Gaps = z.array(z.object({ key: z.string().min(1).max(40), type: z.string(), prompt: z.string().max(5000), options: z.array(z.string().max(500)).max(6), answer: z.string().max(5000), explanation: z.string().max(5000) })).min(1).max(60);
export type Filled = Record<string, Partial<Pick<SheetQuestion, "answer" | "explanation" | "prompt_vi">>>;
/** Answers, solutions and Vietnamese for questions that lack them. Nothing is saved: the teacher sees them in the editor first. */
export async function fillGaps(questions: z.infer<typeof Gaps>): Promise<{ filled?: Filled; error?: string }> {
  const c = await ctx("teacher", "admin");
  if (!aiReady()) return failed(new Error("AI_OFF"), c.t);
  const p = Gaps.safeParse(questions);
  if (!p.success) return invalid(c.t, p.error);
  try {
    const got = await suggestItems("Worksheet", p.data.map((q) => ({ id: q.key, type: q.type, question: q.prompt.replace(/\[\[image:[^\]]*\]\]/g, "[picture you cannot see]"), options: q.options, answer: q.answer, explanation: q.explanation })));
    return { filled: Object.fromEntries([...got].map(([k, s]) => [k, { answer: s.answer.trim(), explanation: s.explanation_en.trim(), prompt_vi: s.prompt_vi.trim() }])) };
  } catch (e) { return failed(e, c.t); }
}
