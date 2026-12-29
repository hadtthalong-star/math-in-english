/** A small drawing for school geometry, kept as shapes so that it can be changed later. */
export type Shape = { k: "point" | "segment" | "dashed" | "arrow" | "circle" | "polygon" | "angle" | "text" | "axes"; p: [number, number][]; s?: string };
export const SIZE = { w: 480, h: 320 };
/** Clicks each tool needs; a polygon takes as many as wanted. */
export const CLICKS: Record<Shape["k"], number> = { point: 1, segment: 2, dashed: 2, arrow: 2, circle: 2, polygon: 0, angle: 3, text: 1, axes: 1 };

type P = readonly [number, number];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (x: number) => Number(x.toFixed(1));
const line = (a: P, b: P, extra = "") => `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" ${extra}/>`;
const label = (x: number, y: number, s: string, anchor = "start") => `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-family="Times New Roman, serif" font-size="18" fill="#000" stroke="none">${esc(s)}</text>`;
function head(a: P, b: P) {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const at = (d: number): P => [b[0] - 10 * Math.cos(t + d), b[1] - 10 * Math.sin(t + d)];
  return line(b, at(0.4)) + line(b, at(-0.4));
}
function angle([a, o, b]: P[]) {
  const u = Math.atan2(a[1] - o[1], a[0] - o[0]), v = Math.atan2(b[1] - o[1], b[0] - o[0]);
  let d = v - u;
  while (d <= -Math.PI) d += 2 * Math.PI;
  while (d > Math.PI) d -= 2 * Math.PI;
  const at = (t: number, r: number): P => [o[0] + r * Math.cos(t), o[1] + r * Math.sin(t)];
  // A right angle gets its square.
  if (Math.abs(Math.abs(d) - Math.PI / 2) < 0.02) { const c = at(u + d / 2, 14 * Math.SQRT2); return { mark: line(at(u, 14), c) + line(c, at(v, 14)), at: at(u + d / 2, 36) }; }
  const [s, e] = [at(u, 24), at(v, 24)];
  return { mark: `<path d="M${n(s[0])} ${n(s[1])}A24 24 0 0 ${d > 0 ? 1 : 0} ${n(e[0])} ${n(e[1])}"/>`, at: at(u + d / 2, 42) };
}
/** The name of a point stands on the outer side of the figure, away from its middle. */
function outward(a: [number, number], shapes: Shape[]): [number, number] {
  const all = shapes.filter((x) => x.k !== "text" && x.k !== "axes").flatMap((x) => x.p);
  const mid = [0, 1].map((i) => all.reduce((t, p) => t + p[i], 0) / (all.length || 1));
  const [dx, dy] = [a[0] - mid[0], a[1] - mid[1]], far = Math.hypot(dx, dy);
  return far < 5 ? [0.7, -0.7] : [dx / far, dy / far];
}
function draw(x: Shape, away: [number, number]): string {
  const [a, b] = x.p;
  switch (x.k) {
    case "point": return `<circle cx="${n(a[0])}" cy="${n(a[1])}" r="3" fill="#000"/>${x.s ? label(a[0] + away[0] * 14, a[1] + away[1] * 14 + 6, x.s, "middle") : ""}`;
    case "segment": return b ? line(a, b) + (x.s ? label((a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2 - 6, x.s) : "") : "";
    case "dashed": return b ? line(a, b, 'stroke-dasharray="6 5"') : "";
    case "arrow": return b ? line(a, b) + head(a, b) : "";
    case "circle": return b ? `<circle cx="${n(a[0])}" cy="${n(a[1])}" r="${n(Math.hypot(b[0] - a[0], b[1] - a[1]))}"/>` : "";
    case "polygon": return `<polygon points="${x.p.map((q) => `${n(q[0])},${n(q[1])}`).join(" ")}"/>`;
    case "angle": { if (x.p.length < 3) return ""; const g = angle(x.p); return g.mark + (x.s ? label(g.at[0], g.at[1] + 6, x.s, "middle") : ""); }
    case "text": return label(a[0], a[1] + 6, x.s ?? "");
    case "axes": {
      const [cx, cy] = a, r = 140, ends: [P, P][] = [[[cx - r, cy], [cx + r, cy]], [[cx, cy + r], [cx, cy - r]]];
      const ticks = Array.from({ length: 13 }, (_, i) => i - 6).filter(Boolean).map((i) => line([cx + i * 20, cy - 3], [cx + i * 20, cy + 3]) + line([cx - 3, cy - i * 20], [cx + 3, cy - i * 20])).join("");
      return ends.map(([s, e]) => line(s, e) + head(s, e)).join("") + ticks + label(cx + r - 4, cy + 20, "x") + label(cx + 8, cy - r + 8, "y") + label(cx - 14, cy + 18, "O") + label(cx + 16, cy + 20, "1") + label(cx - 14, cy - 14, "1");
    }
  }
}
/** Box around the whole drawing, with room for labels. */
export function box(shapes: Shape[]): { x: number; y: number; w: number; h: number } {
  const xs: number[] = [], ys: number[] = [];
  const add = (x: number, y: number, r = 0) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
  for (const s of shapes) {
    if (s.k === "circle" && s.p[1]) add(s.p[0][0], s.p[0][1], Math.hypot(s.p[1][0] - s.p[0][0], s.p[1][1] - s.p[0][1]));
    else if (s.k === "axes") add(s.p[0][0], s.p[0][1], 146);
    else s.p.forEach((q) => add(q[0], q[1]));
    if (s.s) { const w = s.s.length * 10; const [a, b = a] = s.p; const m = s.k === "segment" ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : s.k === "angle" ? s.p[1] : a; if (s.k === "point") add(a[0], a[1], 16 + w / 2); else add(m[0] + 7 + w, m[1] - 20); if (s.k === "angle") add(m[0], m[1], 50 + w / 2); }
  }
  if (!xs.length) return { x: 0, y: 0, ...SIZE };
  const [x, y] = [Math.floor(Math.min(...xs) - 12), Math.floor(Math.min(...ys) - 12)];
  return { x, y, w: Math.ceil(Math.max(...xs) + 12) - x, h: Math.ceil(Math.max(...ys) + 12) - y };
}
export const shapesInner = (shapes: Shape[]) => `<g fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${shapes.map((x) => draw(x, outward(x.p[0], shapes))).join("")}</g>`;
export function shapesSvg(shapes: Shape[]): { svg: string; w: number; h: number } {
  const b = box(shapes);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" width="${b.w * 2}" height="${b.h * 2}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#fff"/>${shapesInner(shapes)}</svg>`, w: b.w, h: b.h };
}
