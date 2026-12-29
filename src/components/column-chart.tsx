type Point = { label: string; value: number };

/** One series over time: a column for each step, its value on hover or focus, and the same numbers as a table. */
export function ColumnChart({ title, points, table }: { title: string; points: Point[]; table: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const every = Math.ceil(points.length / 6);
  const last = points.length - 1;
  return (
    <figure className="card min-w-0">
      <figcaption className="mb-1 font-bold">{title}</figcaption>
      <p className="mb-2 text-xs text-navy-soft tabular-nums">{max}</p>
      <div className="flex h-36 items-stretch border-t border-b border-line border-b-navy-soft">
        {points.map((p, i) => (
          <div key={i} className="group relative flex min-w-0 flex-1 items-end px-px">
            <div className="mx-auto w-full max-w-6 rounded-t bg-navy group-hover:bg-navy-soft" style={{ height: p.value ? `max(3px, ${(p.value / max) * 100}%)` : 0 }} />
            <span className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-navy-deep px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block ${i < points.length / 2 ? "left-0" : "right-0"}`}>{p.label}: <strong>{p.value}</strong></span>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex text-xs text-navy-soft">
        {points.map((p, i) => <span key={i} className="relative h-4 min-w-0 flex-1">{i % every === 0 && (i === 0 || last - i >= every / 2) && <span className="absolute left-0 whitespace-nowrap">{p.label}</span>}</span>)}
      </div>
      <details className="mt-3">
        <summary className="text-sm font-semibold text-navy-soft">{table}</summary>
        <div className="table-wrap mt-2 max-h-60 overflow-y-auto"><table className="table"><tbody>{points.map((p, i) => <tr key={i}><th scope="row" className="font-normal!">{p.label}</th><td className="tabular-nums">{p.value}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
