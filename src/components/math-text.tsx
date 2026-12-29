import { parseBlocks, parseInline, renderMath, type Inline } from "@/lib/mathtext";

function Pieces({ content }: { content: Inline[] }) {
  return content.map((p, i) =>
    p.kind === "math" ? (
      <span key={i} dangerouslySetInnerHTML={{ __html: renderMath(p.value) }} />
    ) : p.kind === "bold" ? (
      <strong key={i}>{p.value}</strong>
    ) : (
      <span key={i}>{p.value}</span>
    ),
  );
}

/** One line of text with $math$ and **bold**. */
export function MathInline({ text }: { text: string }) {
  return <Pieces content={parseInline(text)} />;
}

/** Lesson and brief body: headings, lists, display math. */
export function MathText({ text, lang }: { text: string; lang?: string }) {
  return (
    <div lang={lang} className="max-w-prose space-y-3 leading-relaxed">
      {parseBlocks(text).map((b, i) => {
        if (b.kind === "display")
          return <div key={i} dangerouslySetInnerHTML={{ __html: renderMath(b.value, true) }} />;
        if (b.kind === "list")
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-6 marker:text-gold">
              {b.items.map((item, j) => (
                <li key={j}><Pieces content={item} /></li>
              ))}
            </ul>
          );
        return b.kind === "heading" ? (
          <h2 key={i} className="pt-3 text-xl font-bold"><Pieces content={b.content} /></h2>
        ) : (
          <p key={i}><Pieces content={b.content} /></p>
        );
      })}
    </div>
  );
}
