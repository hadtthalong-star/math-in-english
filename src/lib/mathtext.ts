import katex from "katex";

export type Inline = { kind: "text" | "bold" | "math"; value: string };
export type Block =
  | { kind: "heading" | "paragraph"; content: Inline[] }
  | { kind: "list"; items: Inline[][] }
  | { kind: "display"; value: string };

/** Splits `text **bold** $math$`; `\$` is a literal dollar sign. */
export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  const re = /\$((?:\\.|[^$\\])+)\$|\*\*([^*]+)\*\*/g;
  let last = 0;
  const text = (s: string) => s && out.push({ kind: "text", value: s.replaceAll("\0", "$") });
  const safe = source.replaceAll("\\$", "\0");
  for (const m of safe.matchAll(re)) {
    text(safe.slice(last, m.index));
    out.push(
      m[1] !== undefined
        ? { kind: "math", value: m[1].replaceAll("\0", "\\$") }
        : { kind: "bold", value: m[2].replaceAll("\0", "$") },
    );
    last = m.index + m[0].length;
  }
  text(safe.slice(last));
  return out;
}

/** Small Markdown subset: `## heading`, `- list`, `$$display$$`, paragraphs. */
export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of source.replace(/\r/g, "").split(/(\$\$[\s\S]+?\$\$)/)) {
    if (chunk.length > 4 && chunk.startsWith("$$") && chunk.endsWith("$$")) {
      blocks.push({ kind: "display", value: chunk.slice(2, -2).trim() });
      continue;
    }
    for (const part of chunk.split(/\n\s*\n/)) {
      let para: string[] = [];
      let list: Inline[][] = [];
      const flush = () => {
        if (para.length) blocks.push({ kind: "paragraph", content: parseInline(para.join(" ")) });
        if (list.length) blocks.push({ kind: "list", items: list });
        para = [];
        list = [];
      };
      for (const line of part.split("\n").map((l) => l.trim()).filter(Boolean)) {
        if (line.startsWith("## ")) {
          flush();
          blocks.push({ kind: "heading", content: parseInline(line.slice(3)) });
        } else if (line.startsWith("- ")) {
          if (para.length) flush();
          list.push(parseInline(line.slice(2)));
        } else {
          if (list.length) flush();
          para.push(line);
        }
      }
      flush();
    }
  }
  return blocks;
}

export function validMath(tex: string): boolean {
  try { katex.renderToString(tex, { throwOnError: true, maxExpand: 200 }); return true; } catch { return false; }
}

/** KaTeX escapes its input and `trust` stays off, so the HTML is safe to inject. */
export const renderMath = (tex: string, displayMode = false) =>
  katex.renderToString(tex, { displayMode, throwOnError: false, trust: false, maxExpand: 200 });
