import { IMAGE, splitImages, type Piece, type PlanPart } from "@/lib/teach/plan";
import { MathInline } from "../math-text";

type Urls = Record<string, string>;
function Picture({ m, urls }: { m: RegExpMatchArray; urls: Urls }) {
  const url = urls[m[1].replace(/^.*\//, "")];
  if (!url) return null;
  const [w, h] = [Number(m[2]), Number(m[3])];
  const crop = m[4] ? m[4].split(",").map(Number) : null;
  /* eslint-disable @next/next/no-img-element -- signed, short-lived addresses */
  if (!crop || !w || !h) return <img src={url} alt="" loading="lazy" className="my-2 h-auto max-w-full" style={{ width: w || undefined }} />;
  const [l, t, r, b] = crop;
  return (
    <span className="relative my-2 block max-w-full overflow-hidden" style={{ width: w, aspectRatio: `${w} / ${h}` }}>
      <img src={url} alt="" loading="lazy" className="absolute max-w-none" style={{ width: `${100 / (1 - l - r)}%`, height: `${100 / (1 - t - b)}%`, left: `${(-l / (1 - l - r)) * 100}%`, top: `${(-t / (1 - t - b)) * 100}%` }} />
    </span>
  );
  /* eslint-enable @next/next/no-img-element */
}

/** A line that may hold equations kept as pictures. */
const Line = ({ text, urls }: { text: string; urls: Urls }) => splitImages(text).map((x, i) => {
  const m = x.match(IMAGE), url = m && urls[m[1].replace(/^.*\//, "")];
  if (!m) return <MathInline key={i} text={x} />;
  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived address
  return url ? <img key={i} src={url} alt="" className="mx-0.5 inline-block max-w-full align-middle" style={{ height: Number(m[3]) || 20 }} /> : null;
});

/** Text of a plan or worksheet: every line stands alone, "- " starts a list item, pictures sit on their own line. */
export function Rich({ text, urls = {} }: { text: string; urls?: Urls }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) out.push(<ul key={out.length} className="list-disc space-y-1 pl-6 marker:text-gold">{list.map((l, i) => <li key={i}><Line text={l} urls={urls} /></li>)}</ul>); list = []; };
  for (const l of text.split("\n")) {
    if (l.startsWith("- ")) { list.push(l.slice(2)); continue; }
    flush();
    if (!l.trim()) continue;
    const m = l.trim().match(IMAGE);
    out.push(m ? <Picture key={out.length} m={m} urls={urls} /> : <p key={out.length}><Line text={l} urls={urls} /></p>);
  }
  flush();
  return <div className="space-y-2 wrap-anywhere">{out}</div>;
}

export function Pieces({ pieces, urls = {}, size = "text-sm" }: { pieces: Piece[]; urls?: Urls; size?: string }) {
  return (
    <div lang="en" className="min-w-0 space-y-3 leading-relaxed">
      {pieces.map((p, i) => "text" in p ? <Rich key={i} text={p.text} urls={urls} /> : (
        <div key={i} className="overflow-x-auto">
          <table className={`w-full min-w-md border-collapse ${size}`}>
            <tbody>{p.rows.map((r, y) => (
              <tr key={y} className={y === 0 && p.rows.length > 1 ? "bg-mist font-semibold" : ""}>
                {r.map((c, x) => <td key={x} className="border border-line px-3 py-2 align-top"><Rich text={c} urls={urls} /></td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

/** Groups (PART 1…4) in the order of the source. */
export const grouped = <P extends { group: string }>(parts: P[]) => parts.reduce<{ group: string; parts: P[] }[]>((out, p) => { const last = out.at(-1); if (last?.group === p.group) last.parts.push(p); else out.push({ group: p.group, parts: [p] }); return out; }, []);

export function PlanView({ parts, urls, empty, contents }: { parts: PlanPart[]; urls: Urls; empty: string; contents: string }) {
  return (
    <div className="gap-8 lg:grid lg:grid-cols-[15rem_1fr]">
      <nav className="mb-6 lg:sticky lg:top-4 lg:mb-0 lg:max-h-[90vh] lg:self-start lg:overflow-y-auto">
        <details open className="card p-4 text-sm sm:p-4">
          <summary className="font-semibold">{contents}</summary>
          <ol className="mt-2 space-y-1.5">{parts.map((p) => <li key={p.key}><a className="underline-offset-4 hover:underline" href={`#${p.key}`}>{p.title}</a></li>)}</ol>
        </details>
      </nav>
      <div className="min-w-0 space-y-8">
        {grouped(parts).map((g, i) => (
          <section key={i}>
            {g.group && <h2 lang="en" className="mb-3 rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">{g.group}</h2>}
            <div className="card space-y-7">
              {g.parts.map((p) => (
                <div key={p.key} id={p.key} className="scroll-mt-6">
                  <h3 lang="en" className="mb-2 font-bold">{p.title}</h3>
                  {p.pieces.some((x) => ("text" in x ? x.text.trim() : x.rows.length)) ? <Pieces pieces={p.pieces} urls={urls} /> : <p className="text-navy-soft">{empty}</p>}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
