import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "../action";
import { itemsOf } from "../import/classify";
import type { Fixes } from "../import/text";
import type { Block, Kind } from "../import/types";
import type { T } from "../lang";
import { isPlan } from "./plan";

export type BankSection = {
  id: string; source_id: string; kind: Kind; grade: number; chapter_no: number | null; lesson_no: number | null; lesson_title: string; title: string;
  status: string; published: boolean; lesson_id: string | null; blocks: Block[]; fixes: Fixes; assets: string[];
};
const HEAD = "id, source_id, kind, grade, chapter_no, lesson_no, lesson_title, title, status, published, lesson_id";

export async function sections(supabase: SupabaseClient, kinds: Kind[], grade: number, full = true): Promise<BankSection[]> {
  let q = supabase.from("material_sections").select(full ? `${HEAD}, blocks, fixes, assets` : HEAD).in("kind", kinds).order("grade").order("chapter_no").order("lesson_no").order("position").limit(1000);
  if (grade) q = q.eq("grade", grade);
  return must(await q) as unknown as BankSection[];
}
export async function section(supabase: SupabaseClient, id: string): Promise<BankSection | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from("material_sections").select(`${HEAD}, blocks, fixes, assets`).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as BankSection | null;
}

/** Plans have names of their own; every other section is known by its lesson ("4. Worksheet" says little in a list). */
export const nameOf = (s: Pick<BankSection, "kind" | "title" | "lesson_title">) => (isPlan(s.kind) || !s.lesson_title ? s.title || s.lesson_title : s.lesson_title) || "–";
export const placeOf = (s: Pick<BankSection, "grade" | "chapter_no" | "lesson_no">, t: T) =>
  [`${t("Lớp", "Grade")} ${s.grade}`, s.chapter_no && `${t("Chương", "Chapter")} ${s.chapter_no}`, s.lesson_no && `${t("Bài", "Lesson")} ${s.lesson_no}`].filter(Boolean).join(", ");
/** One value per lesson, used by the lesson filter. */
export const lessonKey = (s: Pick<BankSection, "grade" | "chapter_no" | "lesson_no" | "lesson_title">) => `${s.grade}.${s.chapter_no ?? 0}.${s.lesson_no ?? ""}.${s.lesson_title}`;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
/** Every word typed must occur; accents and case do not matter. */
export const matches = (query: string, ...text: string[]) => { const hay = fold(text.join(" ")); return fold(query).split(/\s+/).filter(Boolean).every((w) => hay.includes(w)); };

const flat = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();
export type Word = { term_en: string; meaning_vi: string; example_en: string; ipa: string };
export const wordsOf = (s: BankSection): Word[] => itemsOf("vocabulary", s.blocks, s.fixes).map((x) => ({ term_en: flat(x.en), meaning_vi: flat(x.vi), example_en: flat(x.ex), ipa: "" })).filter((w) => w.term_en);
export type Sign = { sign: string; read: string; ex: string };
export const signsOf = (s: BankSection): Sign[] => itemsOf("notation", s.blocks, s.fixes).map((x) => ({ sign: flat(x.notation), read: flat(x.read), ex: flat(x.ex) })).filter((x) => x.sign && x.read);

export async function favourites(supabase: SupabaseClient): Promise<Set<string>> {
  return new Set(must(await supabase.from("favourites").select("kind, ref")).map((f) => `${f.kind}:${f.ref}`));
}
