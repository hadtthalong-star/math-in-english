import { blank, cellText, grid, paras, runsToText, type Fixes } from "../import/text";
import type { Block, Kind, Para } from "../import/types";

/** Text in the app's own format, or a table of such texts. Teachers edit these; the original blocks are never changed. */
export type Piece = { text: string } | { rows: string[][] };
export type PlanPart = { key: string; title: string; group: string; minutes?: number; pieces: Piece[] };
export type PlanKind = "lesson_plan" | "segment_plan";

/** The four-part structure shared by the lesson plans in the source documents. */
const G = ["PART 1 – LESSON RATIONALE AND CURRICULUM ALIGNMENT", "PART 2 – CONCEPTUAL FRAMEWORK AND LEARNING EXPECTATIONS", "PART 3 – FEI LEARNING PROCESS", "PART 4 – ASSESSMENT, DIFFERENTIATED PRACTICE AND REFLECTION"];
const NUMBERED: [string, number, string, number][] = [
  ["rationale", 1, "Lesson Rationale", 0], ["outcomes", 2, "Expected Learning Outcomes", 0], ["competencies", 3, "Mathematical Competencies", 0],
  ["big_idea", 4, "Big Idea and Essential Question", 1], ["criteria", 5, "Success Criteria", 1], ["knowledge", 6, "Key Mathematical Knowledge", 1],
  ["vocabulary", 7, "Mathematical Vocabulary", 1], ["difficulties", 8, "Anticipated Difficulties and Teacher Responses", 1],
  ["formative", 9, "Formative Assessment", 3], ["exit", 10, "Exit Ticket", 3], ["practice", 11, "Differentiated Practice", 3],
  ["home", 12, "Home Learning", 3], ["reflection", 13, "Teacher Reflection", 3], ["notes", 14, "Suggested Teacher Notes", 3],
];
const PHASES: [string, string, number][] = [["launch", "PHASE 1. LAUNCH", 15], ["investigation", "PHASE 2. INVESTIGATION", 55], ["synthesis", "PHASE 3. SYNTHESIS", 20]];
const SEGMENT: [string, string][] = [["objectives", "a) Objectives"], ["content", "b) Content"], ["outcomes", "c) Expected outcomes"]];
const STEPS = ["Step 1. Assign the learning task", "Step 2. Perform the learning task", "Step 3. Report and discuss", "Step 4. Conclude and formalise"];
const STEP_HEAD = ["TEACHER AND STUDENTS’ ACTIVITIES", "EXPECTED OUTCOMES"];

const heads = (from: number, to: number) => NUMBERED.slice(from, to).map(([key, n, title, g]): PlanPart => ({ key, title: `${n}. ${title}`, group: G[g], pieces: [{ text: "" }] }));
/** Empty plan in the original structure. */
export const template = (kind: PlanKind): PlanPart[] =>
  kind === "segment_plan"
    ? [...SEGMENT.map(([key, title]): PlanPart => ({ key, title, group: "", pieces: [{ text: "" }] })),
       ...STEPS.map((title, i): PlanPart => ({ key: `step${i + 1}`, title, group: "d) Organisation", pieces: [{ rows: [STEP_HEAD, ["", ""]] }] }))]
    : [...heads(0, 8), ...PHASES.map(([key, title, minutes]): PlanPart => ({ key, title, group: G[2], minutes, pieces: [{ text: "" }] })), ...heads(8, 14)];

// ---------- original blocks -> pieces ----------
const bullet = (s: string) => s.replace(/^\s*[•·▪●–-]\s+/, "- ");
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

type Path = (name: string) => string | undefined;
const pathIn = (assets: string[]): Path => { const byName = new Map(assets.map((a) => [a.replace(/^.*\//, ""), a])); return (n) => byName.get(n); };
/** Pictures travel in text as [[image:path|width|height|crop]]. */
const pictures = (p: Para, path: Path) => p.runs.flatMap((r) => (r.t === "i" && !r.eq && path(r.name) ? [`[[image:${[path(r.name), r.w, r.h, r.crop?.map((x) => Number(x.toFixed(4))).join(",") ?? ""].join("|")}]]`] : []));
/** Old equations are pictures inside a line. Their replacement text loses fractions and roots, so the picture itself stays in the text. */
export function inlineEquations(blocks: Block[], assets: string[]): Block[] {
  const path = pathIn(assets);
  const one = (b: Block): Block => b.k === "t" ? { ...b, rows: b.rows.map((r) => { const seen = new Map<unknown, typeof r[number]>(); return r.map((c) => { if (!seen.has(c)) seen.set(c, { ...c, blocks: c.blocks.map(one) }); return seen.get(c)!; }); }) }
    : b.runs.some((r) => r.t === "i" && r.eq && path(r.name)) ? { ...b, runs: b.runs.map((r) => (r.t === "i" && r.eq && path(r.name) ? { t: "x" as const, s: `[[image:${path(r.name)}|${r.w}|${r.h}|]]` } : r)) } : b;
  return blocks.map(one);
}
export const imageTokens = (blocks: Block[], assets: string[]) => paras(blocks).flatMap((p) => pictures(p, pathIn(assets)));
export const IMAGE = /^\[\[image:([^|\]]+)\|(\d*\.?\d*)\|(\d*\.?\d*)\|([\d.,-]*)\]\]$/;
/** Splits a line at the pictures inside it. */
export const splitImages = (line: string) => line.split(/(\[\[image:[^\]]*\]\])/).filter(Boolean);
/** Storage paths of every picture used in a piece of content. */
export const imagePaths = (content: unknown) => [...new Set([...JSON.stringify(content).matchAll(/\[\[image:([^|\]"]+)\|/g)].map((m) => m[1]))];

function paraLine(p: Para, fixes: Fixes, path: Path): string {
  const pics = pictures(p, path);
  const text = fixes[p.at] ?? (p.mark ? `${p.mark} ` : "") + runsToText(p.runs, true);
  return [text.split("\n").map((l) => bullet(l.trimEnd())).join("\n"), ...pics].filter((x) => x.trim()).join("\n");
}

export function toPieces(blocks: Block[], fixes: Fixes, assets: string[] = []): Piece[] {
  const path = pathIn(assets);
  const lines = (list: Block[]) => paras(list).map((p) => paraLine(p, fixes, path)).filter(Boolean).join("\n");
  const out: Piece[] = [];
  for (const b of inlineEquations(blocks, assets)) {
    if (blank(b)) continue;
    if (b.k === "t") {
      const cells = grid(b);
      const width = Math.max(...cells.map((r) => r.length));
      // A merged cell is written once, in its top left corner.
      out.push({ rows: cells.map((r, i) => Array.from({ length: width }, (_, j) => (!r[j] || r[j] === r[j - 1] || r[j] === cells[i - 1]?.[j] ? "" : lines(r[j].blocks)))) });
      continue;
    }
    const text = lines([b]);
    const last = out.at(-1);
    if (last && "text" in last) last.text += `\n${text}`;
    else if (text) out.push({ text });
  }
  return out;
}

// ---------- structure ----------
export const minutesIn = (s: string) => { const m = s.match(/(\d+)\s*(?:(?:to|-|–)\s*(\d+)\s*)?minutes?/i); return m ? Number(m[2] ?? m[1]) : undefined; };

/** Splits a stored plan at its own headings. Titles stay as they are in the source; text under no known heading stays with the part before it. */
export function parsePlan(kind: PlanKind, blocks: Block[], fixes: Fixes, assets: string[] = []): PlanPart[] {
  const parts: (PlanPart & { blocks: Block[] })[] = [];
  let group = "", num = 0;
  const open = (key: string, title: string, rest?: Block) => parts.push({ key: parts.some((p) => p.key === key) ? `${key}_${parts.length}` : key, title: tidy(title), group, minutes: minutesIn(title), pieces: [], blocks: rest ? [rest] : [] });
  const standard = blocks.some((b) => b.k === "p" && /^\s*PHASE\s+\d/i.test(runsToText(b.runs)));

  for (const b of blocks) {
    if (blank(b)) continue;
    const line = b.k === "p" ? tidy(fixes[b.at] ?? runsToText(b.runs)) : "";
    let m: RegExpMatchArray | null;
    if (b.k === "p" && kind === "segment_plan" && (m = line.match(/^([a-d])\)\s*(Objectives?|Content|Expected outcomes?|Organi[sz]ation)\s*:?\s*(.*)$/i))) {
      const i = "abcd".indexOf(m[1].toLowerCase());
      if (i === 3) { group = `d) ${m[2]}`; continue; }
      open(SEGMENT[i][0], `${m[1]}) ${m[2]}`, m[3] ? { ...b, mark: undefined, runs: [{ t: "x", s: m[3] }] } : undefined);
      // The rest of the line may hold formulas, so it is kept as finished text.
      if (m[3]) { parts.at(-1)!.blocks = []; parts.at(-1)!.pieces = [{ text: m[3] }]; }
      continue;
    }
    if (b.k === "t" && kind === "segment_plan" && b.rows.some((r) => /^Step\s*\d/i.test(cellText(r[0])))) {
      const step = (i: number) => cellText(b.rows[i][0], fixes).match(/^Step\s*(\d)[^\n]*/i);
      const head = step(0) ? null : b.rows[0];
      b.rows.forEach((row, i) => {
        if (row === head) return;
        const s = step(i);
        const rows = head && (s || !parts.length) ? [head, row] : [row];
        if (s) open(`step${s[1]}`, s[0]);
        parts.at(-1)?.blocks.push({ ...b, rows });
      });
      continue;
    }
    if (b.k === "p" && kind === "lesson_plan" && line.length < 160) {
      if (standard) {
        if (/^PART\s+\d\b/i.test(line)) { group = line; continue; }
        if ((m = line.match(/^PHASE\s+(\d)/i)) && PHASES[Number(m[1]) - 1]) { open(PHASES[Number(m[1]) - 1][0], line); continue; }
        if ((m = line.match(/^Activity\s+(\d+)\b/i)) && parts.some((p) => p.key === "investigation") && !parts.some((p) => p.key === "synthesis")) { open(`activity${m[1]}`, line); continue; }
        const known = NUMBERED.find(([, n, title]) => n > num && line.toLowerCase().replace(/\W+/g, " ").trim() === `${n} ${title}`.toLowerCase());
        if (known) { num = known[1]; open(known[0], line); continue; }
      } else if ((m = line.match(/^(I|II|III|IV|V|VI)\.\s+\S/))) { group = line; open(`section_${m[1].toLowerCase()}`, line); continue; }
      else if (group && (m = line.match(/^(\d)\.\s+\S/)) && b.runs.some((r) => r.t === "x" && r.b)) { open(`section_${group.match(/^\w+/)![0].toLowerCase()}_${m[1]}`, line); continue; }
    }
    if (!parts.length) open("intro", "Lesson");
    parts.at(-1)!.blocks.push(b);
  }
  return parts.map(({ blocks: own, ...p }) => ({ ...p, pieces: [...p.pieces, ...toPieces(own, fixes, assets)] })).filter((p) => p.pieces.length || p.key !== "intro");
}

/** Parts taught in class, in order: what a teacher ticks off while teaching. */
export const taught = (parts: PlanPart[]) => {
  const steps = parts.filter((p) => /^(launch|activity\d+|synthesis|exit|step\d)/.test(p.key));
  // A phase without separate activities is itself a step.
  return parts.some((p) => p.key.startsWith("activity")) ? steps : parts.filter((p) => steps.includes(p) || p.key === "investigation");
};

/** Questions of the Teacher Reflection part, one per line or table row. */
export function reflectionQuestions(parts: PlanPart[]): string[] {
  const p = parts.find((x) => x.key === "reflection");
  const found = (p?.pieces ?? []).flatMap((x) => ("text" in x ? x.text.split("\n") : x.rows.map((r) => r[0]))).map((s) => s.replace(/^\s*(?:-|\d+[.)])\s*/, "").trim()).filter((s) => s.length > 8);
  return found.length ? found.slice(0, 12) : ["Which success criteria did students meet, and what is the evidence?", "Which part of the lesson took longer than planned, and why?", "What will I change next time?"];
}

export const partText = (p: PlanPart) => p.pieces.map((x) => ("text" in x ? x.text : x.rows.map((r) => r.join(" | ")).join("\n"))).join("\n");

/** What the teacher says in the original plans: quoted sentences next to the word "teacher". */
export function teacherQuotes(parts: PlanPart[]): { text: string; category: "assign" | "discuss" | "feedback"; at: string }[] {
  const out: { text: string; category: "assign" | "discuss" | "feedback"; at: string }[] = [];
  for (const p of parts) {
    const text = p.pieces.map((x) => ("text" in x ? x.text : x.rows.map((r) => r[0]).join("\n"))).join("\n");
    for (const l of text.split("\n")) {
      if (!/\bteacher\b/i.test(l) && !/^-\s*[“"]/.test(l)) continue;
      for (const m of l.matchAll(/[“"]([^“”"]{12,300})[”"]/g)) {
        const s = m[1].trim();
        if (s.split(/\s+/).length < 4 || !/[.?!]$/.test(s) || /…|\.\.\./.test(s) || out.some((o) => o.text === s)) continue;
        out.push({ text: s, at: p.title, category: /\?$/.test(s) ? "discuss" : /praise|feedback|comment|confirm|remind/i.test(l) ? "feedback" : "assign" });
      }
    }
  }
  return out;
}

export const isPlan = (kind: Kind | string): kind is PlanKind => kind === "lesson_plan" || kind === "segment_plan";
