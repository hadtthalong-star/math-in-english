import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "../action";
import type { Fixes } from "../import/text";
import type { Block, Kind } from "../import/types";
import type { Vocab } from "../types";
import { ipaOf } from "./ipa";
import type { Step } from "./steps";

export type LessonSection = { id: string; kind: Kind; blocks: Block[]; fixes: Fixes; assets: string[]; source_label: string };
export const termKey = (term: string) => term.toLowerCase().trim().slice(0, 120);

/** Pronunciation in order of trust: a teacher's correction, the lesson's own, the built-in list. */
export async function withIpa<V extends Vocab>(supabase: SupabaseClient, words: V[]): Promise<V[]> {
  if (!words.length) return words;
  const rows = must(await supabase.from("pronunciations").select("term, ipa").in("term", [...new Set(words.map((w) => termKey(w.term_en)))]));
  const fixed = new Map(rows.map((r) => [r.term as string, r.ipa as string]));
  return words.map((w) => ({ ...w, ipa: fixed.get(termKey(w.term_en)) || w.ipa || ipaOf(w.term_en) }));
}

export type Outline = { lesson_id: string; open: Step[]; done: Step[] };
export async function outlines(supabase: SupabaseClient, ids: string[]): Promise<Map<string, Outline>> {
  if (!ids.length) return new Map();
  return new Map((must(await supabase.rpc("lesson_outline", { p_lessons: ids })) as Outline[]).map((o) => [o.lesson_id, o]));
}
