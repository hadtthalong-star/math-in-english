import Link from "next/link";
import type { Fixes } from "@/lib/import/text";
import { blank, cellText, paras } from "@/lib/import/text";
import type { Block, Para, Run, Table } from "@/lib/import/types";
import { renderMath } from "@/lib/mathtext";
import { MathInline } from "./math-text";

type Props = {
  blocks: Block[];
  fixes: Fixes;
  /** Picture name -> signed address. */
  urls: Record<string, string>;
  /** Vietnamese by paragraph position, shown while translation is on. */
  vi?: Record<string, string>;
  /** Review mode: positions with open problems, and a link that opens the correction form. */
  marks?: Set<string>;
  editHref?: (at: string) => string;
  editLabel?: string;
  editing?: { at: string; form: React.ReactNode };
};

function Picture({ run, url }: { run: Extract<Run, { t: "i" }>; url?: string }) {
  if (!url) return <span className="rounded bg-mist px-2 py-1 text-sm text-navy-soft">[{run.alt || run.name}]</span>;
  const alt = run.alt || "Figure";
  // Signed addresses change every hour, so the Next image cache would not help here.
  /* eslint-disable @next/next/no-img-element */
  if (run.eq) return <img src={url} alt={alt} className="mx-0.5 inline-block align-middle" style={{ height: run.h || 20 }} />;
  if (!run.crop || !run.w || !run.h) return <img src={url} alt={alt} loading="lazy" className="my-2 inline-block h-auto max-w-full" style={{ width: run.w || undefined }} />;
  const [l, t, r, b] = run.crop;
  const [w, h] = [1 - l - r, 1 - t - b];
  return (
    <span className="relative my-2 inline-block max-w-full overflow-hidden" style={{ width: run.w, aspectRatio: `${run.w} / ${run.h}` }}>
      <img src={url} alt={alt} loading="lazy" className="absolute max-w-none" style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-l / w) * 100}%`, top: `${(-t / h) * 100}%` }} />
    </span>
  );
  /* eslint-enable @next/next/no-img-element */
}

function Runs({ runs, urls }: { runs: Run[]; urls: Props["urls"] }) {
  return runs.map((r, i) => {
    if (r.t === "br") return <br key={i} />;
    if (r.t === "i") return <Picture key={i} run={r} url={urls[r.name]} />;
    if (r.t === "m") {
      const alone = r.d && runs.every((x) => x === r || x.t === "br" || (x.t === "x" && !x.s.trim()));
      return <span key={i} dangerouslySetInnerHTML={{ __html: renderMath(r.tex, !!alone) }} />;
    }
    const Tag = r.v ?? "span";
    return <Tag key={i} className={[r.b && "font-bold", r.i && "italic", r.u && "underline"].filter(Boolean).join(" ") || undefined}>{r.s}</Tag>;
  });
}

function Paragraph({ p, ...x }: Props & { p: Para }) {
  if (blank(p)) return null;
  const fixed = x.fixes[p.at];
  const marked = x.marks?.has(p.at);
  if (x.editing?.at === p.at) return <div id={`b-${p.at}`} className="scroll-mt-24">{x.editing.form}</div>;
  return (
    <div id={x.editHref && `b-${p.at}`} className={`group relative scroll-mt-24 whitespace-pre-wrap wrap-anywhere [tab-size:2] ${marked ? "rounded bg-gold-soft px-1.5 outline outline-gold" : ""} ${p.h ? "font-bold" : ""}`} style={p.lvl ? { paddingLeft: `${p.lvl * 1.25}rem` } : undefined}>
      {fixed === undefined ? <>{p.mark && `${p.mark} `}<Runs runs={p.runs} urls={x.urls} /></> : <MathInline text={fixed} />}
      {x.vi?.[p.at] && <span lang="vi" className="tr block font-normal text-navy-soft"><MathInline text={x.vi[p.at]} /></span>}
      {x.editHref && (
        <Link scroll={false} href={x.editHref(p.at)} className={`ml-2 inline-block text-xs font-semibold text-navy-soft underline ${fixed || marked ? "" : "opacity-0 group-hover:opacity-100 focus:opacity-100"}`}>
          {fixed === undefined ? x.editLabel : `${x.editLabel} ✓`}
        </Link>
      )}
    </div>
  );
}

/** Many tables only place a picture beside text; those have no header row to shade. */
const hasHeader = ({ rows }: Table) =>
  rows.length > 1 && rows[0].length > 1 && rows[0].every((c) => { const s = cellText(c); return s && s.length < 60 && !paras(c.blocks).some((p) => p.runs.some((r) => r.t === "i")); });

/** Extracted content drawn from the stored original, with corrections laid over it. */
export function MaterialView({ blocks, ...x }: Props) {
  return (
    <div lang="en" className="min-w-0 space-y-2 leading-relaxed">
      {blocks.map((b) =>
        b.k === "p" ? <Paragraph key={b.at} p={b} blocks={[]} {...x} /> : (
          <div key={b.at} id={x.editHref && `b-${b.at}`} className="scroll-mt-24 overflow-x-auto">
            <table className={`w-full border-collapse text-sm ${x.marks?.has(b.at) ? "outline-2 outline-gold" : ""}`}>
              <tbody>
                {b.rows.map((row, i) => (
                  <tr key={i} className={i === 0 && hasHeader(b) ? "bg-mist font-semibold" : ""}>
                    {row.map((c, j) => (
                      <td key={j} colSpan={c.cs} rowSpan={c.rs} className="border border-line px-3 py-2 align-top"><MaterialView blocks={c.blocks} {...x} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      )}
    </div>
  );
}
