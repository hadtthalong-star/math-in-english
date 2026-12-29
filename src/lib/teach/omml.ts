import katex from "katex";
import { parseXml, type Node } from "../import/xml";

/** LaTeX -> Word's own equations (OMML), through the MathML that KaTeX writes, so they stay editable in Word. */
export const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:cs="Cambria Math"/></w:rPr>';
const run = (s: string, style = "") => (s ? `<m:r>${style && `<m:rPr>${style}</m:rPr>`}${FONT}<m:t xml:space="preserve">${esc(s)}</m:t></m:r>` : "");
const PLAIN = '<m:sty m:val="p"/>';
const DOUBLE: Record<string, string> = { N: "ℕ", Z: "ℤ", Q: "ℚ", R: "ℝ", P: "ℙ", C: "ℂ", I: "𝕀" };
/** Accents over a letter or a group. */
const ACCENT: Record<string, string> = { "^": "\u0302", "ˆ": "\u0302", "~": "\u0303", "˜": "\u0303", "→": "\u20d7", "⃗": "\u20d7", "←": "\u20d6", "˙": "\u0307", "¨": "\u0308", "ˉ": "\u0305", "¯": "\u0305", "‾": "\u0305", "―": "\u0305", "⏠": "\u0311", "⌢": "\u0311", "⏜": "\u0311" };
const CLOSE = new Set([")", "]", "}", "|", "∣", "∥", "⟩", "⌋", "⌉", ""]);

const e = (tag: string, xml: string) => `<m:${tag}>${xml}</m:${tag}>`;
/** Word shows a dotted box for an empty slot; an invisible character keeps it clear. */
const slot = (tag: string, n: Node | undefined) => e(tag, (n && one(n)) || run("\u200b"));
const text = (n: Node): string => n.s + n.c.map(text).join("");
const sign = (n: Node) => text(n).trim().replace("∣", "|").replace("∥", "‖");
const fence = (n?: Node) => n?.n === "mo" && n.a.fence === "true";

function row(list: Node[]): string {
  const [first, last] = [list[0], list.at(-1)];
  // "\left( … \right)" grows with what it holds; "\left\{ … \right." has no closing sign.
  if (list.length > 1 && fence(first)) {
    const closed = fence(last) && CLOSE.has(text(last!).trim());
    const inner = list.slice(1, closed ? -1 : undefined);
    if (!inner.some(fence)) return e("d", `<m:dPr><m:begChr m:val="${esc(sign(first))}"/><m:endChr m:val="${closed ? esc(sign(last!)) : ""}"/></m:dPr>${e("e", row(inner) || run("\u200b"))}`);
  }
  return list.map(one).join("");
}

function one(n: Node): string {
  const [a, b, c] = n.c;
  switch (n.n) {
    case "annotation": return "";
    case "mi": {
      const s = n.a.mathvariant === "double-struck" ? [...text(n)].map((x) => DOUBLE[x] ?? x).join("") : text(n);
      return run(s, n.a.mathvariant === "bold" ? '<m:sty m:val="b"/>' : [...s].length > 1 || n.a.mathvariant === "normal" ? PLAIN : "");
    }
    case "mn": return run(text(n), n.a.mathvariant === "bold" ? '<m:sty m:val="b"/>' : "");
    case "mo": return run(text(n).replace(/[\u2061-\u2064]/g, ""));
    case "mtext": return run(text(n).replace(/\u00a0/g, " "), "<m:nor/>");
    case "mspace": return parseFloat(n.a.width ?? "0") > 0.1 ? run(" ") : "";
    case "mphantom": return "";
    case "mfrac": return e("f", `${n.a.linethickness && parseFloat(n.a.linethickness) === 0 ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ""}${slot("num", a)}${slot("den", b)}`);
    case "msup": return e("sSup", slot("e", a) + slot("sup", b));
    case "msub": return e("sSub", slot("e", a) + slot("sub", b));
    case "msubsup": return e("sSubSup", slot("e", a) + slot("sub", b) + slot("sup", c));
    case "msqrt": return e("rad", `<m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e("e", row(n.c) || run("\u200b"))}`);
    case "mroot": return e("rad", slot("deg", b) + slot("e", a));
    case "mover": {
      const chr = b?.n === "mo" ? ACCENT[text(b).trim()] : undefined;
      if (chr === "\u0305") return e("bar", `<m:barPr><m:pos m:val="top"/></m:barPr>${slot("e", a)}`);
      return chr ? e("acc", `<m:accPr><m:chr m:val="${chr}"/></m:accPr>${slot("e", a)}`) : e("limUpp", slot("e", a) + slot("lim", b));
    }
    case "munder": return b?.n === "mo" && /^[‾_―̲]$/.test(text(b).trim()) ? e("bar", `<m:barPr><m:pos m:val="bot"/></m:barPr>${slot("e", a)}`) : e("limLow", slot("e", a) + slot("lim", b));
    case "munderover": return e("limUpp", e("e", e("limLow", slot("e", a) + slot("lim", b))) + slot("lim", c));
    case "mtable": {
      const rows = n.c.filter((r) => r.n === "mtr").map((r) => r.c.filter((x) => x.n === "mtd"));
      const width = Math.max(1, ...rows.map((r) => r.length));
      return e("m", `<m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${width}"/><m:mcJc m:val="left"/></m:mcPr></m:mc></m:mcs></m:mPr>${rows.map((r) => e("mr", Array.from({ length: width }, (_, i) => e("e", (r[i] && row(r[i].c)) || run("\u200b"))).join(""))).join("")}`);
    }
    case "menclose": return n.a.notation?.includes("box") ? e("borderBox", e("e", row(n.c))) : row(n.c);
    default: return row(n.c);
  }
}

/** Null when KaTeX cannot read the formula; the caller then keeps the source text. */
export function texToOmml(tex: string): string | null {
  try {
    const html = katex.renderToString(tex, { output: "mathml", throwOnError: true, maxExpand: 200 });
    const xml = html.slice(html.indexOf("<math"), html.lastIndexOf("</math>") + 7).replace(/&nbsp;/g, "\u00a0");
    return `<m:oMath>${row(parseXml(xml).c[0].c) || run("\u200b")}</m:oMath>`;
  } catch { return null; }
}
