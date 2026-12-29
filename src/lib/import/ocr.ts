import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { ask } from "../ai";
import { parseInline } from "../mathtext";
import type { Block, Doc, Flag, Run } from "./types";

/** Change this when the prompt or the shape below changes: results are stored per version. */
export const OCR_VERSION = "1";
export const PAGES_PER_GROUP = 4;

export const OcrBlock = z.object({
  page: z.number().int().describe("Page inside this file part, starting at 1"),
  type: z.enum(["part_heading", "heading", "paragraph", "table", "figure"]),
  text: z.string().describe("Exact text; for a figure, a short neutral description. Empty for a table."),
  rows: z.array(z.array(z.string())).describe("Table cells row by row, header row included. Empty unless type is table."),
  uncertain: z.boolean().describe("True if any word, digit or symbol in this block could not be read with confidence"),
});
export const OcrResult = z.object({ blocks: z.array(OcrBlock) });
export type OcrPages = z.infer<typeof OcrResult>;

const PROMPT = `Transcribe every page of this scanned mathematics teaching material, in reading order.

The transcript is checked against the scan by a teacher and must be the original text, so:
- Copy wording, spelling, numbering and punctuation exactly, in English or Vietnamese as printed. Do not translate, correct, solve, summarise or complete anything, even if the source has a mistake.
- Write formulas in LaTeX between single dollar signs, for example $\\frac{3}{5}$ or $\\widehat{ABC}$. Write a literal dollar sign as \\$. Mark bold words with **double asterisks**.
- Use part_heading for part titles such as "PART 1: VOCABULARY AND WORKSHEETS". Use heading for chapter, lesson, "KEY" and mini project titles. Everything else, including "1. Key vocabulary", "Worksheet" and "Exercise 1", is a paragraph.
- Give each printed line that starts a new item (exercise, a), b), bullet) its own paragraph block. Join lines that merely wrap.
- Give each table as rows of cells, with a line break between lines inside a cell. If a table continues from the previous page without repeating its header, do not invent a header.
- Record each picture or diagram as a figure block at its place, with a short neutral description.
- Skip running headers, footers and page numbers. Return no blocks for a blank page.
- Set uncertain to true when something is hard to read, and still give your best reading.`;

export async function countPages(pdf: Uint8Array) {
  try {
    return (await PDFDocument.load(pdf)).getPageCount();
  } catch {
    throw new Error("BAD_FILE");
  }
}

/** Reads pages `from`..`to` (1-based). Throws OCR_* codes that the interface can explain. */
export async function ocrGroup(pdf: Uint8Array, from: number, to: number): Promise<{ result: OcrPages; model: string }> {
  const source = await PDFDocument.load(pdf);
  const part = await PDFDocument.create();
  for (const p of await part.copyPages(source, Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i))) part.addPage(p);
  const data = await part.saveAsBase64();
  const { text, model } = await ask(OcrResult, [
    { type: "document", source: { type: "base64", media_type: "application/pdf", data } },
    { type: "text", text: PROMPT },
  ], "OCR");
  return { result: parseOcr(text, to - from + 1), model };
}

export function parseOcr(json: string, pages: number): OcrPages {
  let value: unknown;
  try { value = JSON.parse(json); } catch { throw new Error("OCR_FAILED"); }
  const r = OcrResult.safeParse(value);
  if (!r.success || r.data.blocks.some((b) => b.page < 1 || b.page > pages)) throw new Error("OCR_FAILED");
  return r.data;
}

/** Stored page groups -> the same block model as Word files, so both go through one classifier. */
export function ocrToDoc(groups: { page_from: number; result: OcrPages }[]): Doc {
  const doc: Doc = { blocks: [], pages: [], flags: [], media: new Map() };
  const count = new Map<number, number>();
  const runs = (text: string): Run[] =>
    text.split("\n").flatMap((l, i) => [
      ...(i ? [{ t: "br" } as Run] : []),
      ...parseInline(l).map((p): Run => (p.kind === "math" ? { t: "m", tex: p.value } : { t: "x", s: p.value, ...(p.kind === "bold" && { b: 1 as const }) })),
    ]);
  for (const g of [...groups].sort((a, b) => a.page_from - b.page_from)) {
    for (const b of g.result.blocks) {
      const page = g.page_from + b.page - 1;
      const n = (count.get(page) ?? 0) + 1;
      count.set(page, n);
      const at = `p${page}.${n}`;
      const flag = (code: Flag["code"], level: Flag["level"], detail: string, where = at) => doc.flags.push({ code, level, at: where, detail: detail.slice(0, 160) });
      let block: Block;
      if (b.type === "table") {
        block = { k: "t", at, rows: b.rows.map((r, i) => r.map((c, j) => ({ blocks: [{ k: "p", at: `${at}.r${i + 1}c${j + 1}.1`, runs: runs(c) }] }))) };
        if (!b.rows.length) continue;
        if (b.uncertain) flag("ocr_uncertain", "error", b.rows[0].join(" | "), `${at}.r1c1.1`);
      } else {
        const h = b.type === "part_heading" ? 1 : b.type === "heading" ? 2 : undefined;
        block = { k: "p", at, runs: b.type === "figure" ? [{ t: "x", s: `[${b.text}]`, i: 1 }] : runs(b.text), ...(h && { h }) };
        if (b.type === "figure") flag("figure", "error", b.text);
        if (b.uncertain) flag("ocr_uncertain", "error", b.text);
      }
      doc.blocks.push(block);
      doc.pages.push(page);
    }
  }
  return doc;
}
