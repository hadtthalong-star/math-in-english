import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { classify } from "./classify";
import { readDocx } from "./docx";
import { aiReady } from "../ai";
import { countPages, OCR_VERSION, ocrGroup, OcrResult, ocrToDoc, PAGES_PER_GROUP } from "./ocr";
import { paras } from "./text";
import type { Doc, Flag } from "./types";

export type Source = { id: string; kind: "docx" | "pdf"; sha256: string; grade: number | null; file_name: string };
export type Step = { state: "ready" | "busy" } | { state: "reading"; done: number; total: number };
/** Called after each lesson is stored. */
export type OnLesson = (lesson: string, done: number, total: number) => void;
export const filePath = (s: { id: string; kind: string }) => `${s.id}/original.${s.kind}`;
/** The PDF copy of a Word file, opened next to the section under review. */
export const pdfPath = (id: string) => `${id}/copy.pdf`;

const PARALLEL_GROUPS = 3;
const must = <D>(r: { data: D; error: { message: string } | null }) => {
  if (r.error) { console.error(r.error); throw new Error(/^[A-Z_]+$/.test(r.error.message) ? r.error.message : "SAVE_FAILED"); }
  return r.data;
};

/** Moves a source one step on. Word files finish in one step; scans take several, and each finished page group is kept. */
export async function advance(supabase: SupabaseClient, source: Source, onLesson?: OnLesson): Promise<Step> {
  const { data: file } = await supabase.storage.from("materials").download(filePath(source));
  if (!file) throw new Error("BAD_FILE");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== source.sha256) throw new Error("FILE_CHANGED");
  if (source.kind === "docx") return build(supabase, source, () => readDocx(bytes), null, onLesson);

  const pages = await countPages(bytes);
  const total = Math.ceil(pages / PAGES_PER_GROUP);
  const stored = async () => must(await supabase.from("material_ocr").select("page_from, result").eq("sha256", source.sha256).eq("version", OCR_VERSION).not("result", "is", null)) ?? [];
  const have = new Set((await stored()).map((g) => g.page_from as number));
  const todo = Array.from({ length: total }, (_, i) => i * PAGES_PER_GROUP + 1).filter((p) => !have.has(p)).slice(0, PARALLEL_GROUPS);
  if (todo.length) {
    if (!aiReady()) throw new Error("OCR_OFF");
    const results = await Promise.allSettled(todo.map(async (from) => {
      const key = { p_source: source.id, p_version: OCR_VERSION, p_from: from, p_to: Math.min(from + PAGES_PER_GROUP - 1, pages) };
      const claim = must(await supabase.rpc("ocr_claim", key));
      if (claim !== "go") return claim as string;
      try {
        const { result, model } = await ocrGroup(bytes, key.p_from, key.p_to);
        must(await supabase.rpc("ocr_save", { ...key, p_result: result, p_model: model }));
      } catch (error) {
        await supabase.rpc("ocr_save", { ...key, p_result: null, p_model: null });
        throw error;
      }
      return "done";
    }));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    const done = (await stored()).length;
    if (results.every((r) => r.status === "fulfilled" && r.value === "busy")) return { state: "busy" };
    if (done < total) return { state: "reading", done, total };
  }
  const groups = (await stored()).map((g) => ({ page_from: g.page_from as number, result: OcrResult.parse(g.result) }));
  return build(supabase, source, () => ocrToDoc(groups), pages, onLesson);
}

async function build(supabase: SupabaseClient, source: Source, read: () => Doc, pages: number | null, onLesson?: OnLesson): Promise<Step> {
  if (!must(await supabase.rpc("material_claim", { p_source: source.id }))) return { state: "busy" };
  const finish = (error: string | null, grade: number | null, cover: string | null) =>
    supabase.rpc("material_finish", { p_source: source.id, p_error: error, p_grade: grade, p_pages: pages, p_cover: cover });
  try {
    const doc = read();
    const out = classify(doc, source.file_name);
    const grade = source.grade ?? out.grade;
    if (!out.sections.length || !grade) throw new Error("NO_STRUCTURE");
    if (out.grade && out.grade !== grade) out.flags.push({ code: "grade_mismatch", level: "warn", at: "", detail: `${out.grade} ≠ ${grade}` });

    const path = (name: string) => `${source.id}/media/${name}`;
    const files = [...doc.media];
    const upload = async () => {
      for (let f; (f = files.pop()); ) {
        const { error } = await supabase.storage.from("materials").upload(path(f[0]), f[1].data, { contentType: f[1].mime });
        // A second run finds the same pictures already there.
        if (error && !/exist|duplicate/i.test(error.message)) { console.error(error); throw new Error("SAVE_FAILED"); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, upload));

    const flags: (Flag & { section_id: string | null; source_id: string })[] = out.flags.map((f) => ({ ...f, section_id: null, source_id: source.id }));
    const ids = new Map(out.sections.map((s) => [s, randomUUID() as string]));
    const links = out.sections.flatMap((s) => (s.link ? [{ worksheet: ids.get(s), key: ids.get(s.link.key), at: s.link.at }] : []));
    const rows = out.sections.map((section, position) => {
      const { flags: own, ...s } = section;
      delete s.link;
      const id = ids.get(section)!;
      flags.push(...own.map((f) => ({ ...f, section_id: id, source_id: source.id })));
      const assets = [...new Set(paras(s.blocks).flatMap((p) => p.runs.flatMap((r) => (r.t === "i" ? [path(r.name)] : []))))];
      return { ...s, id, source_id: source.id, position, grade, page: s.page || null, chapter_no: s.chapter_no || null, assets };
    });
    // One lesson at a time, a few side by side.
    const lessons = [...Map.groupBy(rows, (r) => `${r.chapter_no ?? 0}.${r.lesson_no ?? 0}`)];
    const total = lessons.length;
    let done = 0;
    const save = async () => {
      for (let l; (l = lessons.shift()); ) {
        for (const batch of bySize(l[1])) must(await supabase.from("material_sections").insert(batch));
        onLesson?.(l[0], ++done, total);
      }
    };
    await Promise.all(Array.from({ length: 4 }, save));
    if (links.length) must(await supabase.rpc("link_answers", { p: links }));
    for (let i = 0; i < flags.length; i += 500) must(await supabase.from("material_flags").insert(flags.slice(i, i + 500)));
    must(await finish(null, grade, out.cover));
    return { state: "ready" };
  } catch (error) {
    const code = error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : "SAVE_FAILED";
    if (code === "SAVE_FAILED") console.error(error);
    await finish(code, null, null);
    throw new Error(code);
  }
}

/** Requests of about one megabyte each. */
function bySize<R>(rows: R[], limit = 1_000_000): R[][] {
  const out: R[][] = [[]];
  let size = 0;
  for (const r of rows) {
    const n = JSON.stringify(r).length;
    if (size + n > limit && out[out.length - 1].length) { out.push([]); size = 0; }
    out[out.length - 1].push(r);
    size += n;
  }
  return out;
}
