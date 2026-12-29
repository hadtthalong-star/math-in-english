import { kid, kids, type Node } from "./xml";

const CHARS: Record<string, string> = {
  "\\": "\\backslash ", "{": "\\{", "}": "\\}", "#": "\\#", $: "\\$", "%": "\\%", "&": "\\&", _: "\\_", "~": "\\sim ", "^": "\\hat{}",
  " ": "\\ ", "\u00a0": "\\ ", "\u2009": "\\,", "\u2002": "\\ ", "\u2003": "\\quad ", "\t": "\\quad ", "\n": " ", "\u200b": "", "\u2061": "", "\u2062": "", "\u2063": "", "\u2064": "",
  "×": "\\times ", "÷": "\\div ", "·": "\\cdot ", "⋅": "\\cdot ", "∙": "\\cdot ", "±": "\\pm ", "−": "-", "–": "-", "∗": "*", "∘": "\\circ ", "°": "^{\\circ}", "º": "^{\\circ}", "℃": "^{\\circ}\\mathrm{C}",
  "≤": "\\le ", "≥": "\\ge ", "≠": "\\ne ", "≈": "\\approx ", "≅": "\\cong ", "∼": "\\sim ", "∽": "\\backsim ", "≡": "\\equiv ", "∝": "\\propto ",
  "∈": "\\in ", "∉": "\\notin ", "∅": "\\varnothing ", "⊂": "\\subset ", "⊃": "\\supset ", "∩": "\\cap ", "∪": "\\cup ", "⋮": "\\mathrel{\\vdots}", "…": "\\ldots ", "⋯": "\\cdots ",
  "⊥": "\\perp ", "⟂": "\\perp ", "∥": "\\parallel ", "∠": "\\angle ", "△": "\\triangle ", "∆": "\\triangle ", "□": "\\square ",
  "→": "\\to ", "←": "\\leftarrow ", "↔": "\\leftrightarrow ", "⇒": "\\Rightarrow ", "⇔": "\\Leftrightarrow ", "⟹": "\\Longrightarrow ", "⟺": "\\Longleftrightarrow ", "∞": "\\infty ", "√": "\\surd ", "∣": "\\mid ", "′": "'", "’": "'",
  "π": "\\pi ", "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "δ": "\\delta ", "Δ": "\\Delta ", "θ": "\\theta ", "φ": "\\varphi ", "ϕ": "\\phi ", "λ": "\\lambda ", "μ": "\\mu ", "ω": "\\omega ", "Ω": "\\Omega ", "ϵ": "\\epsilon ", "ε": "\\varepsilon ",
  "ℕ": "\\mathbb{N}", "ℤ": "\\mathbb{Z}", "ℚ": "\\mathbb{Q}", "ℝ": "\\mathbb{R}", "ℙ": "\\mathbb{P}",
};
const SCRIPT = /[⁰¹²³⁴-⁹⁺⁻⁽⁾ⁿ]+|[₀-₉₊₋₍₎]+/g;
const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾ⁿ", UP_TO = "0123456789+-()n", LOW = "₀₁₂₃₄₅₆₇₈₉₊₋₍₎", LOW_TO = "0123456789+-()";
const FUNCS = new Set(["sin", "cos", "tan", "cot", "log", "ln", "lim", "max", "min", "gcd", "exp", "sec", "csc", "arcsin", "arccos", "arctan"]);
const ACCENT: Record<string, [string, string]> = {
  "\u0302": ["\\hat", "\\widehat"], "^": ["\\hat", "\\widehat"], "\u0303": ["\\tilde", "\\widetilde"], "\u20d7": ["\\vec", "\\overrightarrow"], "\u2192": ["\\vec", "\\overrightarrow"],
  "\u0305": ["\\bar", "\\overline"], "\u0304": ["\\bar", "\\overline"], "\u00af": ["\\bar", "\\overline"], "\u203e": ["\\bar", "\\overline"], "\u0307": ["\\dot", "\\dot"], "\u0308": ["\\ddot", "\\ddot"],
  "\u0311": ["\\overgroup", "\\overgroup"], "\u23dc": ["\\overgroup", "\\overgroup"], "\u2322": ["\\overgroup", "\\overgroup"], "\u20d6": ["\\overleftarrow", "\\overleftarrow"],
};
const NARY: Record<string, string> = { "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "⋃": "\\bigcup", "⋂": "\\bigcap" };

/** Characters of a formula -> LaTeX. */
export const texChars = (s: string) =>
  s
    .split(SCRIPT)
    .reduce<string[]>((out, part, i) => {
      if (i) {
        const script = s.match(SCRIPT)![i - 1];
        const up = UP.includes(script[0]);
        out.push(`${up ? "^" : "_"}{${[...script].map((c) => (up ? UP_TO[UP.indexOf(c)] : LOW_TO[LOW.indexOf(c)])).join("")}}`);
      }
      out.push([...part].map((c) => CHARS[c] ?? c).join(""));
      return out;
    }, [])
    .join("");

/** OMML -> LaTeX. `bad` collects element names that have no conversion, so a person can check them. */
export function ommlToTex(node: Node, bad: Set<string>): string {
  const val = (n: Node | undefined, name: string) => kid(n, name)?.a["m:val"];
  const on = (n: Node | undefined, name: string) => !!kid(n, name) && !["0", "off", "false"].includes(val(n, name) ?? "1");
  const seq = (n: Node | undefined): string => {
    // A degree sign or superscript character after a script needs its own base.
    return (n?.c ?? []).map(one).join("").replace(/(\}|\d|\w)\^\{\\circ\}\^/g, "$1^{\\circ}{}^");
  };
  const arg = (n: Node, name: string) => seq(kid(n, name));
  const base = (n: Node, name = "m:e") => {
    const s = arg(n, name);
    return s.trim() ? (/^[A-Za-z0-9]$/.test(s) ? s : `{${s}}`) : "{}";
  };
  const fence = (c: string, side: "left" | "right") => {
    const map: Record<string, string> = { "": ".", "{": "\\{", "}": "\\}", "|": "|", "‖": "\\|", "⟨": "\\langle", "⟩": "\\rangle", "⌊": "\\lfloor", "⌋": "\\rfloor", "⌈": "\\lceil", "⌉": "\\rceil" };
    const d = map[c] ?? ("()[]/".includes(c) ? c : undefined);
    if (d === undefined) bad.add(`delimiter ${c}`);
    return `\\${side}${d ?? "."} `;
  };
  const one = (n: Node): string => {
    const pr = kid(n, `${n.n}Pr`);
    switch (n.n) {
      case "m:oMath": case "m:e": case "m:num": case "m:den": case "m:sup": case "m:sub": case "m:deg": case "m:lim": case "m:fName": case "m:box":
        return seq(n);
      case "m:r": {
        const text = kids(n, "m:t").map((t) => t.s).join("");
        for (const c of n.c) if (!["m:t", "m:rPr", "w:rPr", "w:br", "w:lastRenderedPageBreak"].includes(c.n)) bad.add(c.n);
        const p = kid(n, "m:rPr");
        const scr = val(p, "m:scr");
        if (on(p, "m:nor")) return text.trim() ? `\\text{${text.replace(/[\\{}$%&#_^~]/g, (c) => ("\\~^".includes(c) ? "" : `\\${c}`))}}` : "\\ ";
        const tex = texChars(text);
        if (scr === "double-struck") return `\\mathbb{${tex}}`;
        if (FUNCS.has(text.trim())) return `\\${text.trim()} `;
        return val(p, "m:sty") === "p" && /^[A-Za-z]+$/.test(text) ? `\\mathrm{${tex}}` : tex;
      }
      case "m:f": {
        const type = val(pr, "m:type");
        const [a, b] = [arg(n, "m:num"), arg(n, "m:den")];
        if (type === "lin" || type === "skw") return `{${a}}/{${b}}`;
        return type === "noBar" ? `\\genfrac{}{}{0pt}{}{${a}}{${b}}` : `\\frac{${a}}{${b}}`;
      }
      case "m:sSup": return `${base(n)}^{${arg(n, "m:sup")}}`;
      case "m:sSub": return `${base(n)}_{${arg(n, "m:sub")}}`;
      case "m:sSubSup": return `${base(n)}_{${arg(n, "m:sub")}}^{${arg(n, "m:sup")}}`;
      case "m:sPre": return `{}_{${arg(n, "m:sub")}}^{${arg(n, "m:sup")}}${base(n)}`;
      case "m:rad": {
        const deg = on(pr, "m:degHide") ? "" : arg(n, "m:deg").trim();
        return `\\sqrt${deg ? `[${deg}]` : ""}{${arg(n, "m:e")}}`;
      }
      case "m:d": {
        const sep = val(pr, "m:sepChr") ?? "|";
        return `${fence(val(pr, "m:begChr") ?? "(", "left")}${kids(n, "m:e").map(seq).join(sep === "|" ? "\\,|\\," : texChars(sep))}${fence(val(pr, "m:endChr") ?? ")", "right")}`;
      }
      case "m:func": return `${arg(n, "m:fName")}${arg(n, "m:e")}`;
      case "m:acc": {
        const chr = val(pr, "m:chr") ?? "\u0302";
        const cmd = ACCENT[chr];
        const e = arg(n, "m:e");
        if (!cmd) { bad.add(`accent ${chr}`); return e; }
        return `${cmd[e.trim().length > 1 ? 1 : 0]}{${e}}`;
      }
      case "m:bar": return `\\${val(pr, "m:pos") === "top" ? "overline" : "underline"}{${arg(n, "m:e")}}`;
      case "m:limLow": return `\\underset{${arg(n, "m:lim")}}{${arg(n, "m:e")}}`;
      case "m:limUpp": return `\\overset{${arg(n, "m:lim")}}{${arg(n, "m:e")}}`;
      case "m:groupChr": return `\\${val(pr, "m:pos") === "top" ? "overbrace" : "underbrace"}{${arg(n, "m:e")}}`;
      case "m:borderBox": return `\\boxed{${arg(n, "m:e")}}`;
      case "m:nary": {
        const op = NARY[val(pr, "m:chr") ?? "∫"];
        if (!op) bad.add("m:nary");
        return `${op ?? ""}_{${arg(n, "m:sub")}}^{${arg(n, "m:sup")}}{${arg(n, "m:e")}}`;
      }
      case "m:eqArr": return `\\begin{array}{l}${kids(n, "m:e").map((e) => seq(e).replaceAll("\\&", "")).join("\\\\ ")}\\end{array}`;
      case "m:m": {
        const rows = kids(n, "m:mr").map((r) => kids(r, "m:e").map(seq));
        return `\\begin{array}{${"c".repeat(Math.max(1, ...rows.map((r) => r.length)))}}${rows.map((r) => r.join(" & ")).join("\\\\ ")}\\end{array}`;
      }
      default:
        if (!/Pr$/.test(n.n) && !/^w:(bookmark|proofErr|lastRendered)/.test(n.n)) bad.add(n.n);
        return "";
    }
  };
  // Spaces typed in the formula are written as "\\ " and must survive; only layout spaces go.
  return seq(node).replace(/^\s+|(?<!\\)\s+$/g, "");
}
