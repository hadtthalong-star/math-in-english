import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "../action";
import { title, type Lang, type T } from "../lang";
import { generate, shuffle, type AnswerLink, type SourceSection } from "../lesson/generate";
import { splitExamples } from "../lesson/source";
import { SKILLS } from "../tests";
import type { Question, QuestionType, Skill } from "../types";
import { toPieces } from "./plan";
import { fromWorksheet } from "./sheet";

// ---------- search ----------
export type Filter = { grade: number; topic: string; lesson: string; skill: string; type: string; q: string };
export type BankQuestion = Question & { created_by: string | null; topic: { grade: number; title_en: string; title_vi: string } };

/** Newest first, with the full count, so a cut list can say so. */
export async function searchQuestions(supabase: SupabaseClient, f: Filter, limit: number): Promise<{ rows: BankQuestion[]; total: number }> {
  let q = supabase.from("questions").select("*, topic:topics!inner(grade, title_en, title_vi)", { count: "exact" }).eq("topic.grade", f.grade);
  if (f.topic) q = q.eq("topic_id", f.topic);
  if (f.lesson) q = q.eq("lesson_id", f.lesson);
  if (f.skill) q = q.eq("skill", f.skill);
  if (f.type) q = q.eq("type", f.type);
  if (f.q.trim()) q = q.ilike("search", `%${f.q.trim().toLowerCase().replace(/[\\%_]/g, "\\$&")}%`);
  const r = await q.order("created_at", { ascending: false }).order("id").limit(limit);
  return { rows: must(r) as unknown as BankQuestion[], total: r.count ?? 0 };
}

/** Random questions per skill. Practice questions are left out: students have seen their answers. */
export async function drawQuestions(supabase: SupabaseClient, f: Filter, want: Record<Skill, number>, not: string[]): Promise<{ rows: BankQuestion[]; short: Skill[] }> {
  const short: Skill[] = [];
  const picked: string[] = [];
  for (const skill of SKILLS.filter((s) => want[s] > 0)) {
    let q = supabase.from("questions").select("id, topic:topics!inner(grade)").eq("topic.grade", f.grade).eq("skill", skill).eq("practice", false);
    if (f.topic) q = q.eq("topic_id", f.topic);
    if (f.lesson) q = q.eq("lesson_id", f.lesson);
    const ids = must(await q.limit(1000)).map((x) => x.id as string).filter((id) => !not.includes(id));
    if (ids.length < want[skill]) short.push(skill);
    picked.push(...shuffle(ids, crypto.randomUUID()).slice(0, want[skill]));
  }
  if (!picked.length) return { rows: [], short };
  const rows = must(await supabase.from("questions").select("*, topic:topics!inner(grade, title_en, title_vi)").in("id", picked)) as unknown as BankQuestion[];
  return { rows: rows.sort((a, b) => picked.indexOf(a.id) - picked.indexOf(b.id)), short };
}

export type TopicRow = { id: string; grade: number; title_en: string; title_vi: string };
export type LessonRow = { id: string; topic_id: string; title_en: string; title_vi: string };
export type Scope = { topics: { id: string; grade: number; name: string }[]; lessons: { id: string; topic: string; name: string }[] };
export async function scopes(supabase: SupabaseClient, lang: Lang): Promise<Scope> {
  const [topics, lessons] = await Promise.all([
    supabase.from("topics").select("id, grade, title_en, title_vi").order("grade").order("position"), supabase.from("lessons").select("id, topic_id, title_en, title_vi").order("position").limit(1000)]);
  return {
    topics: (must(topics) as TopicRow[]).map((x) => ({ id: x.id, grade: x.grade, name: title(x, lang) })),
    lessons: (must(lessons) as LessonRow[]).map((x) => ({ id: x.id, topic: x.topic_id, name: title(x, lang) })),
  };
}

// ---------- questions from the original ----------
export type SourceQuestion = {
  section_id: string; key: string; type: QuestionType; skill: Skill; prompt: string; options: string[]; unit: string; answer: string; explanation: string; label: string;
  /** Students may have met the answer in the Student Zone. */
  seen: boolean;
};
export type LiveSection = SourceSection & { assets: string[] };
const flat = (blocks: SourceSection["blocks"], s: LiveSection) => toPieces(blocks, s.fixes, s.assets).map((x) => ("text" in x ? x.text : x.rows.map((r) => r.join(" | ")).join("\n"))).join("\n").trim();

/** Everything in the published sections of a lesson that can be asked in a test. No AI: prompts and answers are the original's. */
export function sourceQuestions(lesson: { no: number; title: string }, sections: LiveSection[], keys: SourceSection[], links: AnswerLink[], open: Set<string>): SourceQuestion[] {
  const skill: Record<string, Skill> = { words: "word", notation: "word", sentences: "sentence" };
  const names: Record<string, string> = { words: "Key vocabulary", notation: "Mathematical notation", sentences: "Key vocabulary, example sentence" };
  const words = generate(lesson, sections.filter((s) => s.kind === "vocabulary" || s.kind === "notation"), []).map((i): SourceQuestion => ({
    section_id: i.section_id, key: i.source_key, type: i.type as QuestionType, skill: skill[i.step], prompt: i.prompt_en, options: i.options ?? [], unit: "", answer: i.answer, explanation: i.explanation_en ?? "", label: names[i.step], seen: open.has(i.source_key),
  }));
  const maths = sections.filter((s) => s.kind === "worksheet").flatMap((s, n) => fromWorksheet(lesson, s, keys, links).questions.map((q): SourceQuestion => {
    const own = q.key!.replace(/^[^-]*-/, "");
    return { section_id: s.id, key: own, type: q.type, skill: "math", prompt: q.prompt, options: q.options, unit: q.unit, answer: q.answer, explanation: q.explanation, label: q.label!, seen: open.has(`${n ? `s${n + 1}` : ""}${own}`) };
  }));
  const writing = sections.filter((s) => s.kind === "worked_examples").flatMap((s) => (splitExamples(s.blocks, s.fixes) ?? []).flatMap((e, i): SourceQuestion[] => {
    const [prompt, answer] = [flat(e.problem, s).replace(/\n?\**solution\**\s*:?\s*\**\s*$/i, ""), flat(e.solution, s)];
    return prompt && answer ? [{ section_id: s.id, key: `e${i + 1}`, type: "open", skill: "paragraph", prompt: `Write a complete solution in English.\n${prompt}`.slice(0, 5000), options: [], unit: "", answer: answer.slice(0, 5000), explanation: "", label: "Worked examples", seen: true }] : [];
  }));
  return [...words, ...writing, ...maths];
}

export async function loadSource(supabase: SupabaseClient, lessonId: string, t: T) {
  const sections = must(await supabase.from("material_sections").select("id, source_id, kind, grade, chapter_no, lesson_no, lesson_title, blocks, fixes, assets").eq("lesson_id", lessonId).eq("status", "approved").eq("published", true).order("position")) as unknown as (LiveSection & { source_id: string; grade: number; chapter_no: number; lesson_no: number; lesson_title: string })[];
  if (!sections.length) return null;
  const first = sections[0];
  const sheets = sections.filter((s) => s.kind === "worksheet").map((s) => s.id);
  const links = sheets.length ? (must(await supabase.from("material_links").select("worksheet_id, key_id, key_at").in("worksheet_id", sheets)) as AnswerLink[]) : [];
  const linked = links.length ? `,id.in.(${links.map((l) => l.key_id).join(",")})` : "";
  const keys = must(await supabase.from("material_sections").select("id, kind, blocks, fixes, status").eq("source_id", first.source_id).eq("kind", "answer_key").or(`chapter_no.eq.${first.chapter_no}${linked}`));
  const open = new Set(must(await supabase.from("lesson_items").select("source_key").eq("lesson_id", lessonId).eq("approved", true)).map((x) => x.source_key as string));
  const have = new Set(must(await supabase.from("questions").select("section_id, source_key").in("section_id", sections.map((s) => s.id))).map((x) => `${x.section_id}|${x.source_key}`));
  const ready = keys.filter((k) => k.status === "approved");
  return {
    label: `${t("Lớp", "Grade")} ${first.grade}, ${t("Chương", "Chapter")} ${first.chapter_no}, ${t("Bài", "Lesson")} ${first.lesson_no}`,
    items: sourceQuestions({ no: first.lesson_no, title: first.lesson_title }, sections, ready as unknown as SourceSection[], links, open).map((q) => ({ ...q, have: have.has(`${q.section_id}|${q.key}`) })),
    waiting: keys.length > ready.length,
  };
}
