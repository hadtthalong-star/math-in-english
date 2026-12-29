import type { Block, Cell, Para, Run, Table } from "./types";

export type Fixes = Record<string, string>;

/** Paragraph -> the app's own text format (`$math$`, `**bold**`), used for vocabulary, corrections and searching. */
export function runsToText(runs: Run[], bold = false): string {
  return runs
    .map((r) => {
      if (r.t === "m") return `$${r.tex}$`;
      if (r.t === "br") return "\n";
      if (r.t === "i") return r.eq ? (r.alt ?? "") : "";
      const s = r.s.replaceAll("$", "\\$");
      if (r.v && s.trim()) return `$${r.v === "sup" ? "^" : "_"}{\\text{${s.replace(/[\\{}%&#_^~]/g, "")}}}$`;
      return bold && r.b && s.trim() && !s.includes("*") ? s.replace(/^(\s*)([\s\S]*?)(\s*)$/, "$1**$2**$3") : s;
    })
    .join("");
}
export const paraText = (p: Para, fixes?: Fixes) => fixes?.[p.at] ?? (p.mark ? `${p.mark} ` : "") + runsToText(p.runs);
export const blockText = (b: Block, fixes?: Fixes): string =>
  b.k === "p" ? paraText(b, fixes) : b.rows.map((r) => r.map((c) => cellText(c, fixes)).join(" | ")).join("\n");
export const cellText = (c: Cell | undefined, fixes?: Fixes) => (c?.blocks ?? []).map((b) => blockText(b, fixes)).join("\n").trim();
export const blank = (b: Block) => b.k === "p" && b.runs.every((r) => r.t === "br" || (r.t === "x" && !r.s.trim()));

/** Plain words for comparing titles: case, punctuation and spacing do not matter. */
export const norm = (s: string) => s.replace(/\\[a-z]+/gi, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Rows with merged cells filled in, so a cell shared by several rows or columns is found from each of them. */
export function grid(t: Table): Cell[][] {
  const out: Cell[][] = t.rows.map(() => []);
  t.rows.forEach((row, i) => {
    let col = 0;
    for (const c of row) {
      while (out[i][col]) col++;
      for (let y = i; y < Math.min(out.length, i + (c.rs ?? 1)); y++) for (let x = col; x < col + (c.cs ?? 1); x++) out[y][x] = c;
      col += c.cs ?? 1;
    }
  });
  return out;
}

/** Every paragraph, table cells included. */
export function paras(blocks: Block[]): Para[] {
  return blocks.flatMap((b) => (b.k === "p" ? [b] : b.rows.flatMap((r) => r.flatMap((c) => paras(c.blocks)))));
}
