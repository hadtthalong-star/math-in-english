import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { must } from "../action";
import type { AnswerLink } from "../lesson/generate";
import type { BankSection } from "./bank";
import type { Media } from "./docx";
import { fromWorksheet } from "./sheet";
import type { SheetQuestion } from "./slides";

/**
 * Exercises of the approved worksheets of a lesson, with the answers of an approved key and Vietnamese that was approved before.
 * `noKey`: exercises there are, but the key of the lesson is missing or not approved.
 */
export async function approvedExercises(supabase: SupabaseClient, list: BankSection[]): Promise<{ questions: SheetQuestion[]; intro: string; noKey: boolean }> {
  const sheets = list.filter((s) => s.kind === "worksheet");
  if (!sheets.length) return { questions: [], intro: "", noKey: false };
  const ids = sheets.map((s) => s.id);
  const [links, items] = await Promise.all([
    supabase.from("material_links").select("worksheet_id, key_id, key_at").in("worksheet_id", ids).then((r) => must(r) as AnswerLink[]),
    supabase.from("lesson_items").select("prompt_en, prompt_vi").in("section_id", ids).eq("approved", true).neq("prompt_vi", "").then((r) => must(r)),
  ]);
  const keys = links.length ? (must(await supabase.from("material_sections").select("id, kind, blocks, fixes").in("id", links.map((l) => l.key_id)).eq("status", "approved")) as BankSection[]) : [];
  const vi = new Map(items.map((i) => [i.prompt_en as string, i.prompt_vi as string]));
  const out = sheets.map((s) => fromWorksheet({ no: s.lesson_no ?? 0, title: s.lesson_title }, s, keys, links.filter((l) => l.worksheet_id === s.id && keys.some((k) => k.id === l.key_id))));
  // A lesson may have two worksheets; the second one says so.
  const questions = out.flatMap((x, i) => x.questions.map((q) => ({ ...q, prompt_vi: vi.get(q.prompt.replace(/\n\[\[image:[^\]]*\]\]/g, "")) ?? "", ...(i && { label: `${q.label} (worksheet ${i + 1})` }) })));
  return { questions, intro: out.map((x) => x.intro).filter(Boolean).join("\n"), noKey: sheets.some((s) => !links.some((l) => l.worksheet_id === s.id && keys.some((k) => k.id === l.key_id))) };
}

/** Pictures for a Word file. Drawings stored as SVG become PNG, which every version of Word shows. */
export async function mediaOf(supabase: SupabaseClient, paths: string[]): Promise<Map<string, Media>> {
  const all = await Promise.all(paths.slice(0, 150).map(async (path): Promise<[string, Media] | null> => {
    try {
      const { data } = await supabase.storage.from(path.startsWith("sheets/") ? "sheets" : "materials").download(path);
      if (!data) return null;
      const raw = Buffer.from(await data.arrayBuffer());
      const meta = await sharp(raw).metadata();
      const ext = meta.format === "png" ? "png" : meta.format === "jpeg" ? "jpg" : meta.format === "gif" ? "gif" : null;
      if (ext) return [path, { data: raw, ext, w: meta.width, h: meta.height }];
      const { data: png, info } = await sharp(raw, { density: 200 }).png().toBuffer({ resolveWithObject: true });
      return [path, { data: png, ext: "png", w: info.width, h: info.height }];
    } catch { return null; }
  }));
  return new Map(all.filter((x) => x !== null));
}
