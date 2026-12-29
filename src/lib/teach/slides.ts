import type { Example } from "../lesson/source";
import type { Fixes } from "../import/text";
import type { Vocab } from "../types";
import { toPieces, type Piece, type PlanPart } from "./plan";

/** `teacher` slides hold answers or notes for the teacher and are left out unless chosen by hand. */
export type Slide = { title: string; sub?: string; pieces: Piece[]; big?: boolean; say?: string; teacher?: boolean };

const STAFF_PARTS = new Set(["intro", "rationale", "competencies", "difficulties", "formative", "reflection", "notes"]);
/** A line that gives something away: "Answers. …", "Expected insight. …", "Teacher emphasis: …". */
const AWAY = /^[-*\s]*(?:\d+[.)]\s*)?(?:expected|answers?\b|answer key|teacher|suggested|sample (?:answer|solution)|model answer|solution|key idea for the teacher|note for)/i;
const LABEL = /^\**(?:foundation|developing|application|challenge|activity\s+\d+|step\s+\d+)\b/i;
const AWAY_COLUMN = /expected|answer|teacher action|teacher response|suggested|evidence|solution|true or false|correction/i;

/** One column left of a two-column plan table reads better as plain text without its header. */
const single = (rows: string[][]): Piece => (rows[0].length === 1 ? { text: rows.slice(1).map((r) => r[0]).join("\n") } : { rows });

/** Separates what students may see from what only the teacher should. */
export function splitPieces(pieces: Piece[]): { open: Piece[]; away: Piece[] } {
  const open: Piece[] = [], away: Piece[] = [];
  let hiding = false;
  for (const p of pieces) {
    if ("text" in p) {
      const a: string[] = [], b: string[] = [];
      for (const l of p.text.split("\n")) {
        if (LABEL.test(l)) hiding = false;
        const hit = AWAY.test(l);
        // "Suggested solution:" alone on its line covers what follows, up to the next label.
        if (hit && l.replace(/\*/g, "").trim().endsWith(":")) hiding = true;
        (hit || hiding ? b : a).push(l);
      }
      if (a.join("").trim()) open.push({ text: a.join("\n") });
      if (b.join("").trim()) away.push({ text: b.join("\n") });
      continue;
    }
    if (hiding) { away.push(p); continue; }
    const hidden = (p.rows[0] ?? []).map((h) => AWAY_COLUMN.test(h) && !/activit/i.test(h));
    const keep = (want: boolean) => p.rows.map((r) => r.filter((_, j) => hidden[j] === want));
    if (!hidden.some(Boolean)) open.push(p);
    else {
      if (!hidden.every(Boolean)) open.push(single(keep(false)));
      away.push(single(keep(true)));
    }
  }
  return { open, away };
}

const SIZE = 650;
/** Long text continues on another slide; tables are kept whole. */
function paginate(pieces: Piece[]): Piece[][] {
  const pages: Piece[][] = [];
  let page: Piece[] = [], size = 0;
  const flush = () => { if (page.length) pages.push(page); page = []; size = 0; };
  for (const p of pieces) {
    if ("rows" in p) {
      const n = p.rows.flat().join("").length;
      if (size && size + n > SIZE) flush();
      page.push(p); size += n;
      continue;
    }
    let lines: string[] = [];
    const put = () => { if (lines.length) page.push({ text: lines.join("\n") }); lines = []; };
    for (const l of p.text.split("\n")) {
      if (size && size + l.length > SIZE) { put(); flush(); }
      lines.push(l); size += l.length + 40;
    }
    put();
  }
  flush();
  return pages;
}

const make = (base: Omit<Slide, "pieces">, pieces: Piece[]) => { const pages = paginate(pieces); return pages.map((x, i): Slide => ({ ...base, title: pages.length > 1 ? `${base.title} (${i + 1}/${pages.length})` : base.title, pieces: x })); };

export function planSlides(parts: PlanPart[]): Slide[] {
  return parts.flatMap((p) => {
    if (STAFF_PARTS.has(p.key) || /^c\)/i.test(p.title)) return make({ title: p.title, sub: p.group, teacher: true }, p.pieces);
    const { open, away } = splitPieces(p.pieces);
    // The step heading is already the title of the slide.
    for (const x of open) if ("text" in x) x.text = x.text.split("\n").filter((l, i) => i > 0 || l.replace(/\*/g, "").trim() !== p.title).join("\n");
    return [...make({ title: p.title, sub: p.group }, open), ...make({ title: p.title, sub: p.group, teacher: true }, away)];
  });
}

export const wordSlides = (words: Vocab[], say: (s: string) => string): Slide[] =>
  words.map((w) => ({ title: w.term_en, sub: w.ipa, big: true, say: say(w.term_en), pieces: [{ text: w.meaning_vi }, ...(w.example_en ? [{ text: w.example_en }] : [])] }));

export const notationSlides = (rows: { sign: string; read: string }[], say: (s: string) => string): Slide[] =>
  rows.map((r) => ({ title: r.sign, big: true, say: say(r.read), pieces: [{ text: r.read }] }));

/** The problem first; the solution on its own slide after it. */
export const exampleSlides = (examples: Example[], fixes: Fixes, assets: string[]): Slide[] =>
  examples.flatMap((e, i) => [
    ...make({ title: `Example ${i + 1}` }, toPieces(e.problem, fixes, assets)),
    ...make({ title: `Example ${i + 1}: Solution` }, toPieces(e.solution, fixes, assets)),
  ]);

export type SheetQuestion = {
  type: "mcq" | "truefalse" | "numeric" | "text" | "open"; prompt: string; options: string[]; unit: string; answer: string; explanation: string;
  prompt_vi?: string; options_vi?: string[];
  /** Where the question comes from; see `Question` in sheet.ts. */
  key?: string; origin?: Origin; section?: string; label?: string; edited?: boolean; ai?: string[]; checked?: boolean; picture?: boolean;
};
export type Origin = "source" | "ai" | "translated" | "teacher";
/** Options with their Vietnamese beside them, when there is any. */
export const optionTexts = (q: { options: string[]; options_vi?: string[] }) => q.options.map((o, i) => { const vi = q.options_vi?.[i]?.trim(); return vi && vi !== o.trim() ? `${o} / ${vi}` : o; });
/** What an answer reads like, whatever the question type stores. */
export const answerText = (q: Pick<SheetQuestion, "type" | "options" | "answer" | "unit">) =>
  q.type === "mcq" ? (q.options[Number(q.answer)] ?? "") : q.type === "truefalse" ? (q.answer === "true" ? "True" : "False") : q.type === "text" ? q.answer.split("|")[0].trim() : [q.answer, q.unit].filter(Boolean).join(" ");

export const sheetSlides = (questions: SheetQuestion[], both = false): Slide[] =>
  questions.flatMap((q, i) => [
    ...make({ title: `Question ${i + 1}` }, [{ text: [q.prompt, ...(both && q.prompt_vi ? [q.prompt_vi] : []), ...(both ? optionTexts(q) : q.options).map((o, n) => `**${"ABCDEF"[n]}.** ${o}`)].join("\n") }]),
    ...(answerText(q) || q.explanation ? make({ title: `Question ${i + 1}: Answer`, teacher: true }, [{ text: [answerText(q), q.explanation].filter(Boolean).join("\n") }]) : []),
  ]);
