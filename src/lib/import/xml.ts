/** Small reader for the XML inside Office files. Keeps source offsets so originals can be cut out unchanged. */
export type Node = { n: string; a: Record<string, string>; c: Node[]; s: string; from: number; to: number };

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.includes("&")
    ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e: string) => {
        if (e[0] !== "#") return NAMED[e] ?? all;
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
      })
    : s;

export function parseXml(xml: string): Node {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("BAD_FILE");
  const root: Node = { n: "", a: {}, c: [], s: "", from: 0, to: xml.length };
  const stack = [root];
  const tag = /<(?:!--[\s\S]*?--|\?[\s\S]*?\?|!\[CDATA\[([\s\S]*?)\]\]|(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?))>/g;
  let last = 0;
  for (let m; (m = tag.exec(xml)); ) {
    const top = stack[stack.length - 1];
    if (m.index > last) top.s += decode(xml.slice(last, m.index));
    last = tag.lastIndex;
    if (m[1] !== undefined) top.s += m[1];
    if (m[3] === undefined) continue;
    if (m[2]) {
      if (stack.length < 2 || top.n !== m[3]) throw new Error("BAD_FILE");
      top.to = last;
      stack.pop();
      continue;
    }
    const a: Record<string, string> = {};
    for (const p of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[p[1]] = decode(p[2] ?? p[3]);
    const node: Node = { n: m[3], a, c: [], s: "", from: m.index, to: last };
    top.c.push(node);
    if (!m[5]) {
      if (stack.length > 400) throw new Error("BAD_FILE");
      stack.push(node);
    }
  }
  if (stack.length !== 1) throw new Error("BAD_FILE");
  return root;
}

export const kid = (n: Node | undefined, name: string) => n?.c.find((c) => c.n === name);
export const kids = (n: Node | undefined, name: string) => n?.c.filter((c) => c.n === name) ?? [];
export function find(n: Node | undefined, name: string): Node | undefined {
  for (const c of n?.c ?? []) {
    const hit = c.n === name ? c : find(c, name);
    if (hit) return hit;
  }
}
export function findAll(n: Node, name: string, out: Node[] = []): Node[] {
  for (const c of n.c) {
    if (c.n === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}
