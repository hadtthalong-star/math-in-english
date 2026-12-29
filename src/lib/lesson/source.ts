// Reads the structure inside approved sections: exercises, answer keys, worked examples.
import { blank, blockText, cellText, grid, norm, paras, paraText, type Fixes } from "../import/text";
import type { Block, Table } from "../import/types";

export type Part = { label: string; text: string };
export type Exercise = { no: number; blocks: Block[]; intro: string; parts: Part[] };

const EXERCISE = /^\s*(?:exercise|question)\s*(\d+)\s*[.:–-]?\s*/i;
const plain = (s: string) => s.replace(/[\t ]+/g, " ").replace(/^\s+|\s+$/g, "");

/** "intro a) … b) …" -> parts in order. A label only counts when it is the next letter. */
export function splitParts(text: string): { intro: string; parts: Part[] } {
  const marks: { at: number; end: number; label: string }[] = [];
  for (const m of text.matchAll(/(^|[\s;.,])\(?([a-j])\)(?=\s|\$|[A-Z\d–-]|$)/g)) {
    // Not inside a formula: an odd number of dollar signs before it means the formula is still open.
    const before = text.slice(0, m.index).replaceAll("\\$", "");
    if ((before.split("$").length - 1) % 2 || m[2] !== "abcdefghij"[marks.length]) continue;
    marks.push({ at: m.index + m[1].length, end: m.index + m[0].length, label: m[2] });
  }
  if (!marks.length) return { intro: plain(text), parts: [] };
  return { intro: plain(text.slice(0, marks[0].at)), parts: marks.map((m, i) => ({ label: m.label, text: plain(text.slice(m.end, marks[i + 1]?.at)) })) };
}

/** Some worksheets put exercises and their figure side by side in a table. The figure belongs to the first exercise of its row. */
function unwrap(b: Block, fixes: Fixes): Block[] {
  const starts = (x: Block) => x.k === "p" && EXERCISE.test(paraText(x, fixes));
  if (b.k !== "t" || !paras([b]).some(starts)) return [b];
  return b.rows.flatMap((row) => {
    const own = row.filter((c) => c.blocks.some(starts)).flatMap((c) => c.blocks);
    const beside = row.filter((c) => !c.blocks.some(starts)).flatMap((c) => c.blocks);
    const second = own.findIndex((x, i) => i > 0 && starts(x));
    return second < 0 ? [...own, ...beside] : [...own.slice(0, second), ...beside, ...own.slice(second)];
  });
}

/** Whatever stands before the first exercise is returned as `lead`. */
export function splitExercises(blocks: Block[], fixes: Fixes): { lead: Block[]; exercises: Exercise[] } {
  const lead: Block[] = [];
  const groups: { no: number; blocks: Block[] }[] = [];
  for (const b of blocks.flatMap((x) => unwrap(x, fixes))) {
    const m = b.k === "p" && paraText(b, fixes).match(EXERCISE);
    if (m) groups.push({ no: Number(m[1]), blocks: [b] });
    else (groups.at(-1)?.blocks ?? lead).push(b);
  }
  return {
    lead: lead.filter((b) => !blank(b)),
    exercises: groups.map((g) => ({ ...g, ...splitParts(g.blocks.map((b) => blockText(b, fixes)).join("\n").replace(EXERCISE, "")) })),
  };
}

export type KeyRow = { label: string; text: string; at: string };
export const keyRows = (blocks: Block[], fixes: Fixes): KeyRow[] =>
  blocks.filter((b): b is Table => b.k === "t").flatMap((t) => grid(t).slice(1).map((r) => ({
    label: plain((r.length > 2 ? `${cellText(r[0])}. ${cellText(r[1])}` : cellText(r[0])).replace(/\s+/g, " ")), text: cellText(r.at(-1), fixes), at: r[0]?.blocks[0]?.at ?? t.at,
  })));

const words = (s: string) => new Set(norm(s.replace(/^[\d.\s]+/, "")).split(" ").filter((w) => w && !["of", "the", "and", "a", "an", "in", "to", "with"].includes(w)).map((w) => w.replace(/s$/, "")));
/** Shared words over all words, so "Natural numbers" is not "Addition of natural numbers". */
const overlap = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both / (x.size + y.size - both || 1);
};
/**
 * The key's row for a lesson. Number and title must support each other, or the title must be clearly the best match.
 * Otherwise there is no answer: a missing answer is safer than another lesson's.
 */
export function keyFor(rows: KeyRow[], no: number, title: string): KeyRow | undefined {
  const scored = rows.map((r) => ({ r, s: overlap(r.label, title) })).sort((a, b) => b.s - a.s);
  const numbered = scored.find((x) => Number(x.r.label.match(/^\d+/)?.[0]) === no);
  if (numbered && numbered.s >= 0.4 && numbered.s >= scored[0].s - 0.25) return numbered.r;
  return scored[0]?.s >= 0.6 && scored[0].s - (scored[1]?.s ?? 0) >= 0.1 ? scored[0].r : undefined;
}

/** "Ex 1. a) True; b) False. Ex 2. 7" -> answers by exercise. */
export function splitKey(text: string): Map<number, { whole: string; parts: Part[] }> {
  const out = new Map<number, { whole: string; parts: Part[] }>();
  const marks = [...text.matchAll(/(?<=^|\s)Ex(?:ercise)?\.?\s*(\d+)\s*[.:)]?\s*/g)];
  marks.forEach((m, i) => {
    const body = plain(text.slice(m.index + m[0].length, marks[i + 1]?.index));
    const { intro, parts } = splitParts(body);
    out.set(Number(m[1]), { whole: body, parts: intro ? [] : parts });
  });
  return out;
}

/**
 * Every exercise of a worksheet beside its answer. `none`: no answer; `whole`: an answer that does not follow
 * the parts a), b), … one by one, so it is not split.
 */
export type Pair = { exercise: Exercise; state: "full" | "whole" | "none"; answer: string; parts: string[] };
export function pairUp(blocks: Block[], fixes: Fixes, row: KeyRow | undefined): Pair[] {
  const answers = row ? splitKey(row.text) : new Map<number, { whole: string; parts: Part[] }>();
  return splitExercises(blocks, fixes).exercises.map((exercise) => {
    const key = answers.get(exercise.no);
    if (!key?.whole) return { exercise, state: "none", answer: "", parts: [] };
    const n = exercise.parts.length;
    // "multiply; divide; of." answers a), b), c) in order when there is exactly one short answer for each.
    const list = n > 1 && !key.parts.length ? key.whole.replace(/[.;\s]+$/, "").split(/\s*;\s*/) : [];
    const parts = n > 0 && key.parts.length === n ? key.parts.map((p) => p.text) : list.length === n && list.every((x) => x && x.length <= 40 && !/[:.]\s|^[a-z]\)/i.test(x)) ? list : [];
    return { exercise, state: parts.length || !n ? "full" : "whole", answer: key.whole, parts };
  });
}

export type Marking = { type: "truefalse" | "mcq" | "numeric" | "text" | "open"; answer: string; unit: string; options: string[] };
const open = (answer: string): Marking => ({ type: "open", answer, unit: "", options: [] });

/** Decides whether a computer can mark this answer fairly. Anything uncertain stays an open answer. */
export function marking(source: string): Marking {
  const answer = plain(source).replace(/[;,]+$/, "").trim();
  const bare = answer.replace(/\*\*/g, "").replace(/[.;,\s]+$/, "");
  const tf = bare.match(/^(true|false)\b/i);
  // "True" or "False. The first step is …", but not "True: 3, false: 2".
  if (tf && /^(true|false)(?:$|[.,;:(\s–-])/i.test(bare) && !/\b(true|false)\b/i.test(bare.slice(tf[0].length))) return { type: "truefalse", answer: tf[1].toLowerCase(), unit: "", options: [] };
  if (/^(yes|no)$/i.test(bare)) return { type: "mcq", answer: /^yes$/i.test(bare) ? "0" : "1", unit: "", options: ["Yes", "No"] };
  const s = bare.replaceAll("\\$", "¤").replaceAll("$", "").replace(/\\left|\\right/g, "").replace(/\\[ ,;:!]/g, " ").replace(/\\text\{([^}]*)\}/g, "$1").replace(/−/g, "-").replace(/\^\{\\circ\}/g, "°").replace(/\s+/g, " ").trim();
  const m = s.match(/^(?:([a-zA-Z])\s?=\s?)?(¤)?\s?(-?)\s?(?:(\d{1,3}(?: \d{3})+|\d+)(\.\d+)?)?\s?(?:\\d?frac\{(-?\d+)\}\{(\d+)\})?\s?(¤)?((?:\\?%|°|[a-zA-Zđ²³]+(?:[ /][a-zA-Z²³]+){0,2})?)$/);
  if (!m || (m[4] === undefined && m[6] === undefined)) return open(answer);
  const [, name, money, sign, int, dec, num, den, money2, unit] = m;
  // Words after the number may carry meaning ("5 or more"), so only a short plain unit passes.
  if (unit && /\b(or|and|to|is|are|times|if|than|not|over|remainder)\b/i.test(unit)) return open(answer);
  // "2x" is an expression, not two of the unit x.
  if (/^[a-zA-Z]$/.test(unit) && !/^[mglL]$/.test(unit)) return open(answer);
  const whole = int?.replaceAll(" ", "");
  if (whole && dec && num) return open(answer);
  // "21/56" asks for that very fraction; 3/8 has the same value but is not the answer.
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
  if (num && !whole && gcd(Number(num), Number(den)) > 1) return { type: "text", answer: `${sign}${num}/${den}`, unit: unit.replace("\\", ""), options: [] };
  const value = num === undefined ? `${whole}${dec ?? ""}` : whole ? `${Number(whole) * Number(den) + Number(num)}/${den}` : `${num}/${den}`;
  return { type: "numeric", answer: (sign + value).replace("--", ""), unit: (money || money2 ? "$" : unit.replace("\\", "")) || (name ? `${name} =` : ""), options: [] };
}

export type Example = { ref: string; problem: Block[]; solution: Block[] };
/** Splits worked examples into problem and solution. Null when no solution is marked, e.g. when everything stands in one table. */
export function splitExamples(blocks: Block[], fixes: Fixes): Example[] | null {
  const out: Example[] = [];
  let solving = false;
  for (const b of blocks.filter((x) => !blank(x))) {
    const text = blockText(b, fixes);
    const start = b.k === "p" && /^\s*(?:\*\*)?(?:example\s*\d+|\d+\.\s)/i.test(text);
    if (start && (/example/i.test(text.slice(0, 12)) || !out.some((e) => /^\s*(?:\*\*)?example/i.test(blockText(e.problem[0], fixes))))) { out.push({ ref: b.at, problem: [b], solution: [] }); solving = /solution\s*:?\s*$/i.test(text); continue; }
    if (!out.length) { if (/worked example/i.test(text)) continue; out.push({ ref: b.at, problem: [b], solution: [] }); solving = false; continue; }
    const e = out[out.length - 1];
    if (!solving && b.k === "p" && /^\s*(?:\*\*)?(solution|proof|answer)\b/i.test(text)) { solving = true; if (!/^\W*(solution|proof|answer)\W*$/i.test(text)) e.solution.push(b); continue; }
    (solving ? e.solution : e.problem).push(b);
    if (!solving && /solution\s*:?\s*(\*\*)?\s*$/i.test(text)) solving = true;
  }
  return out.some((e) => e.solution.length) ? out : null;
}
