// Turns "$\frac{3}{5}$ of x" into words a speech engine can read. Returns "" when a formula is too complex
// to read reliably, so the page shows no Listen button instead of a wrong reading.
const NAMES: Record<string, string> = {
  times: "times", cdot: "times", div: "divided by", pm: "plus or minus", le: "is less than or equal to", leq: "is less than or equal to", ge: "is greater than or equal to", geq: "is greater than or equal to",
  ne: "is not equal to", neq: "is not equal to", approx: "is approximately equal to", in: "is an element of", notin: "is not an element of", subset: "is a subset of", parallel: "is parallel to", perp: "is perpendicular to",
  angle: "angle", triangle: "triangle", Delta: "delta", pi: "pi", alpha: "alpha", beta: "beta", gamma: "gamma", theta: "theta", sin: "sine", cos: "cosine", tan: "tangent", cot: "cotangent",
  cong: "is congruent to", sim: "is similar to", Rightarrow: "implies", ldots: "and so on", dots: "and so on", cdots: "and so on", circ: "degrees", infty: "infinity", cap: "intersect", cup: "union", "%": "percent", "$": "dollars", lbrace: "", rbrace: "", "{": "", "}": "",
};
const SKIP = new Set(["left", "right", "displaystyle", ",", ";", ":", "!", " ", "quad", "qquad", "limits"]);
const SIGNS: Record<string, string> = { "+": "plus", "-": "minus", "−": "minus", "=": "equals", "<": "is less than", ">": "is greater than", "/": "over", "'": "prime", "|": "", "(": ",", ")": ",", "[": ",", "]": ",", ",": ",", ";": ",", ":": "to", "×": "times", "÷": "divided by", "°": "degrees", "%": "percent", "∈": "is an element of" };

export function mathToSpeech(tex: string): string {
  let i = 0;
  const fail = () => { throw new Error(); };
  const group = (): string => {
    while (tex[i] === " ") i++;
    if (tex[i] === "{") { i++; const s = run("}"); i++; return s; }
    if (tex[i] === "\\") return command();
    return tex[i++] ?? "";
  };
  const command = (): string => {
    const m = tex.slice(i).match(/^\\([a-zA-Z]+|.)/)!;
    if (!m) return fail();
    i += m[0].length;
    const c = m[1];
    if (c === "frac" || c === "dfrac" || c === "tfrac") { const [a, b] = [group(), group()]; return / /.test(a + b) ? `the fraction ${a}, over ${b},` : `${a} over ${b}`; }
    if (c === "sqrt") { if (tex[i] === "[") { const end = tex.indexOf("]", i); const n = tex.slice(i + 1, end); i = end + 1; return n === "3" ? `the cube root of ${group()}` : fail(); } return `the square root of ${group()}`; }
    if (["widehat", "hat"].includes(c)) return `angle ${group().split("").join(" ")}`;
    if (["text", "mathrm", "textbf", "mathbf", "mathbb", "overline", "operatorname"].includes(c)) { const g = group(); return c === "mathbb" ? `the set ${g}` : c === "overline" ? fail() : g; }
    if (SKIP.has(c)) return "";
    return c in NAMES ? NAMES[c] : fail();
  };
  const run = (end: string): string => {
    const out: string[] = [];
    while (i < tex.length && tex[i] !== end) {
      const ch = tex[i];
      if (ch === "\\") out.push(command());
      else if (ch === "{") out.push(group());
      else if (ch === "^") {
        i++;
        const p = group().trim();
        out.push(p === "2" ? "squared" : p === "3" ? "cubed" : p === "degrees" ? p : p === "prime" ? p : `to the power of ${p}`);
      } else if (ch === "_") { i++; out.push(`sub ${group()}`); }
      else if (/\d/.test(ch)) { const n = tex.slice(i).match(/^\d+(?:(?:\\ | )\d{3}(?!\d))*(?:[.]\d+)?/)![0]; i += n.length; out.push(n.replace(/[\\ ]/g, "")); }
      else if (/[a-zA-Z]/.test(ch)) { out.push(ch); i++; }
      else if (ch in SIGNS) { out.push(SIGNS[ch]); i++; }
      else if (/[\s.~]/.test(ch)) i++;
      else return fail();
    }
    return out.filter(Boolean).join(" ");
  };
  try {
    return run("").replace(/\s+/g, " ").replace(/ ,/g, ",").replace(/(^[, ]+|[, ]+$)/g, "").replace(/,(\s*,)+/g, ",");
  } catch {
    return "";
  }
}

export function textToSpeech(text: string): string {
  let ok = true;
  const out = text.replaceAll("\\$", "\0").replace(/\*\*/g, "").replace(/\$([^$]+)\$/g, (_, tex) => { const s = mathToSpeech(tex.replaceAll("\0", "\\$")); if (!s) ok = false; return ` ${s} `; })
    .replace(/\0\s?(\d[\d., ]*\d|\d)/g, "$1 dollars").replaceAll("\0", "").replace(/…|\.{3}/g, ", something, ").replace(/_{2,}/g, " blank ").replace(/\s+([.,;:?!])/g, "$1").replace(/\s+/g, " ").trim();
  return ok ? out : "";
}

/** A vocabulary term without its word class: "factor (v)" -> "factor". */
export const spoken = (term: string) => textToSpeech(term.replace(/\((?:n|v|adj|adv|noun|verb|phr|abbr)\.?\)/gi, " "));

/** Formulas found in lesson text with a reliable reading, each once, at most `max`. */
export function formulasIn(texts: string[], max = 10): { tex: string; read: string }[] {
  const all = texts.flatMap((x) => [...x.replaceAll("\\$", "").matchAll(/\$([^$]+)\$/g)].map((m) => m[1].trim()));
  return [...new Set(all)].map((tex) => ({ tex, read: mathToSpeech(tex) })).filter((f) => f.read && /[\\=<>+^]/.test(f.tex)).slice(0, max);
}
