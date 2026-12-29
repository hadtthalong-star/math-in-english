import { grid, cellText, blank, runsToText, type Fixes } from "../import/text";
import type { Block, Table } from "../import/types";
import type { Criterion } from "../types";
import { toPieces, type PlanPart } from "./plan";

/** Sections of a mini project, in the order they are shown. */
export const PROJECT_PARTS: [key: string, title: string][] = [
  ["overview", "Overview"], ["goal", "Project Goal"], ["contents", "Required Contents"], ["products", "Final Products"],
  ["rules", "Rules of Engagement"], ["qa", "Q&A Session"], ["expressions", "Suggested Mathematical Expressions"], ["challenge", "Optional Challenge"],
];
export const projectTemplate = (): PlanPart[] => PROJECT_PARTS.slice(0, 7).map(([key, title]) => ({ key, title, group: "", pieces: [{ text: "" }] }));

/** Headings as they are written in the source documents. */
const HEADS: [string, RegExp][] = [
  ["overview", /^overview$/i], ["goal", /^project goals?$/i],
  ["contents", /^(?:(?:required|suggested) contents?|guided investigation tasks\b.*|required structure\b.*|checkpoint 1\b.*)$/i],
  ["rules", /^rules of engagement$/i], ["qa", /^q\s*&\s*a(?: session)?$/i],
  ["expressions", /^suggested (?:mathematical|statistical)\b.{0,60}$/i], ["challenge", /^optional\b.{0,80}$/i], ["rubric", /^assessment rubric\b.*$/i],
];
const strip = (s: string) => s.replace(/\*\*/g, "").replace(/^\s*(?:[•·●▪○–-]|[a-z]\))\s*/i, "").replace(/\s+/g, " ").trim();
/** Labels of the overview; one of them ends the list of final products. */
const LABEL = /^(?:time\s?frame|group size|suggested materials?|materials?|tools?|difficulty)\b/i;

export type ProjectSource = { parts: PlanPart[]; rubric: Criterion[]; total: number | null; missing: string[] };

/** Splits an original mini project at its own headings. Titles and text stay as they are; whatever has no heading of its own stays with the part before it. */
export function parseProject(title: string, blocks: Block[], fixes: Fixes, assets: string[] = []): ProjectSource {
  const found = new Map<string, { title: string; blocks: Block[] }>();
  let now = "overview";
  let table: Table | null = null;
  const into = (key: string, name: string) => { now = key; const had = found.get(key); if (!had) found.set(key, { title: name, blocks: [] }); return Boolean(had); };
  for (const b of blocks) {
    if (blank(b)) continue;
    if (b.k === "t") {
      if (!table && /^criteri/i.test(cellText(b.rows[0][0]))) { table = b; continue; }
    } else {
      const line = strip(fixes[b.at] ?? runsToText(b.runs));
      // The name of the project and of the chapter are shown elsewhere.
      if (!found.size && (/^chapter\s+\d+\b/i.test(line) || line.toLowerCase() === title.toLowerCase())) continue;
      const head = HEADS.find(([, re]) => re.test(line.replace(/\s*:$/, "")));
      const colon = line.indexOf(":");
      if (head?.[0] === "challenge" && colon > 0 && colon < line.length - 1) into("challenge", line.slice(0, colon)); // the text follows on the same line
      else if (head) {
        // A second heading of the same kind ("Required structure …") is kept as text.
        if (!into(head[0], line.replace(/\s*:$/, ""))) continue;
      } else if (now === "overview" && /^final products?\b[^:]{0,20}:/i.test(line)) {
        const [name, rest] = [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()];
        into("products", name);
        if (!rest) continue;
      } else if (now === "products" && LABEL.test(line)) into("overview", "Overview");
      else if (now === "rules" && /^q\s*&\s*a session\s*:\s*\S/i.test(line)) into("qa", "Q&A Session");
    }
    if (!found.has(now)) into(now, PROJECT_PARTS.find(([k]) => k === now)?.[1] ?? "Overview");
    found.get(now)!.blocks.push(b);
  }
  const { rubric, total } = readRubric(table, fixes);
  const extra = found.get("rubric");
  // A scoring table that cannot be read stays in the text.
  if (table && !rubric.length) (extra ?? found.set("rubric", { title: "Assessment Rubric", blocks: [] }).get("rubric")!).blocks.push(table);
  const order = [...PROJECT_PARTS.map(([k]) => k), "rubric"];
  const parts = order.flatMap((key): PlanPart[] => { const p = found.get(key); return p?.blocks.length ? [{ key, title: p.title, group: "", pieces: toPieces(p.blocks, fixes, assets) }] : []; });
  return { parts, rubric, total, missing: [...PROJECT_PARTS.slice(0, 7).filter(([k]) => !parts.some((p) => p.key === k)).map(([, n]) => n), ...(rubric.length ? [] : ["Assessment Rubric"])] };
}

function readRubric(table: Table | null, fixes: Fixes): { rubric: Criterion[]; total: number | null } {
  if (!table) return { rubric: [], total: null };
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const rows = grid(table).slice(1).map((r) => ({ name: flat(cellText(r[0], fixes)), about: r.length > 2 ? flat(cellText(r[1], fixes)) : "", max: Number(cellText(r.at(-1), fixes).match(/\d+(?:\.\d+)?/)?.[0] ?? 0) }));
  return {
    rubric: rows.filter((r) => r.name && r.max > 0 && !/^total\b/i.test(r.name)).map((r) => ({ en: (r.about ? `${r.name}: ${r.about}` : r.name).slice(0, 500), vi: "", max: r.max })),
    total: rows.find((r) => /^total\b/i.test(r.name))?.max ?? null,
  };
}

/** Members per group as the overview states it: "Group Size: 4–5 students". */
export function groupSize(parts: PlanPart[]): [number, number] | null {
  const text = parts.filter((p) => p.key === "overview").flatMap((p) => p.pieces.map((x) => ("text" in x ? x.text : x.rows.flat().join("\n")))).join("\n");
  const m = text.match(/group size\W*(\d+)(?:\s*(?:–|-|to)\s*(\d+))?/i);
  return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null;
}

/** Splits students into groups of `size` in the given order; nobody is left alone in a small last group. */
export function splitGroups<X>(students: X[], size: number): X[][] {
  if (!students.length) return [];
  const n = Math.max(1, Math.round(students.length / Math.max(1, size)));
  const out: X[][] = Array.from({ length: n }, () => []);
  students.forEach((s, i) => out[Math.floor((i * n) / students.length)].push(s));
  return out;
}
