// Arithmetic checks on formulas. Anything this small reader does not fully understand is left alone.

type Vars = Record<string, number>;
const TOKEN = /\s*(\d{1,3}(?:(?:\\ |\\,| |~)\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?|\\(?:d|t)?frac|\\sqrt|\\times|\\cdot|\\div|\\%|\\\{|\\\}|[a-zA-Z]|[-+:/^(){}[\]])/y;

/** Value of a TeX expression, or null when it holds anything but plain arithmetic and the given letters. */
export function value(tex: string, vars: Vars = {}): number | null {
  const s = tex.replace(/\\left|\\right/g, "").replace(/−|–/g, "-").replace(/×/g, "\\times ").replace(/·/g, "\\cdot ").replace(/\\text\{\s*\}|\\[;:!]|\\q?quad/g, " ")
    // Spaces typed around signs; those inside 2\ 895 stay for the tokenizer.
    .replace(/(?<!\d)(?:\\[ ,]|~)|(?:\\[ ,]|~)(?!\d{3}(?!\d))/g, " ").trim();
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const from = TOKEN.lastIndex;
    const m = TOKEN.exec(s);
    if (!m) { if (!s.slice(from).trim()) break; return null; }
    tokens.push(m[1]);
  }
  if (!tokens.length) return null;
  let i = 0;
  const bad = () => { throw new Error("unreadable"); };
  const eat = (t: string) => (tokens[i] === t ? (i++, true) : false);
  const need = (t: string) => { if (!eat(t)) bad(); };
  const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}", "\\{": "\\}" };
  const group = (): number => { need("{"); const v = sum(); need("}"); return v; };
  const sum = (): number => {
    let v = product();
    for (;;) { if (eat("+")) v += product(); else if (eat("-")) v -= product(); else return v; }
  };
  const product = (): number => {
    let v = signed();
    for (;;) {
      if (eat("\\times") || eat("\\cdot")) v *= signed();
      else if (eat(":") || eat("/") || eat("\\div")) v /= signed();
      else if (tokens[i] !== undefined && /^(?:[a-zA-Z([{]|\\\{|\\sqrt|\\[dt]?frac)$/.test(tokens[i])) {
        // 2\frac{1}{3} may be a mixed number or a product.
        if (/frac$/.test(tokens[i]) && /^\d/.test(tokens[i - 1])) bad();
        v *= power();
      } else return v;
    }
  };
  const signed = (): number => (eat("-") ? -signed() : eat("+") ? signed() : power());
  const power = (): number => {
    let v = atom();
    while (eat("^")) v = v ** (tokens[i] === "{" ? group() : atom());
    return eat("\\%") ? v / 100 : v;
  };
  const atom = (): number => {
    const t = tokens[i++];
    if (t === undefined) return bad() as never;
    if (/^\d/.test(t)) return Number(t.replace(/\\ |\\,| |~/g, ""));
    if (/frac$/.test(t)) { const a = group(); return a / group(); }
    if (t === "\\sqrt") {
      let n = 2;
      if (eat("[")) { n = sum(); need("]"); }
      const v = group();
      return v < 0 && n % 2 ? -((-v) ** (1 / n)) : v ** (1 / n);
    }
    if (CLOSE[t]) { const v = sum(); need(CLOSE[t]); return v; }
    if (/^[a-zA-Z]$/.test(t) && Object.hasOwn(vars, t)) return vars[t];
    return bad() as never;
  };
  try {
    const v = sum();
    return i === tokens.length && Number.isFinite(v) ? v : null;
  } catch { return null; }
}

/** Equal, or equal once rounded to the decimals that are written. */
const same = (a: number, b: number, texts: string[] = []) => {
  const places = Math.min(...texts.flatMap((t) => { const m = t.trim().match(/^-?[\d\s\\]*\.(\d+)$/); return m ? [m[1].length] : []; }), 99);
  return Math.abs(a - b) <= Math.max(1e-9 * Math.max(1, Math.abs(a), Math.abs(b)), places < 99 ? 0.5000001 * 10 ** -places : 0);
};

/** First step of "a = b = c" whose two sides are both plain arithmetic but differ. */
export function falseEquality(tex: string): string | null {
  const sides = tex.replace(/[.,;\s]+$/, "").split("=");
  for (let i = 1; i < sides.length; i++) {
    const [a, b] = [value(sides[i - 1]), value(sides[i])];
    if (a !== null && b !== null && !same(a, b, [sides[i - 1], sides[i]])) return `${sides[i - 1].trim()} = ${sides[i].trim()}`;
  }
  return null;
}

/** A fraction, root or power with nothing in it. */
export const hasGap = (tex: string) => !tex.trim() || /\\[dt]?frac\{\s*\}|\\[dt]?frac\{[^{}]*\}\{\s*\}|\\sqrt(?:\[[^\]]*\])?\{\s*\}|\^\{\s*\}|[□⬚]/.test(tex);

const formulas = (s: string) => [...s.replaceAll("\\$", " ").matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);

/**
 * Puts "x = 5" from the key into the equation of the exercise. Returns the clash, or null when it fits or
 * cannot be judged: only an exercise with one equation in one unknown is checked.
 */
export function answerClash(prompt: string, answer: string): string | null {
  const equations = formulas(prompt).filter((f) => f.includes("="));
  if (equations.length !== 1) return null;
  const sides = equations[0].replace(/[.,;\s]+$/, "").split("=");
  if (sides.length !== 2) return null;
  for (const f of formulas(answer).flatMap((x) => x.split(/[;,]|\\(?:ho|or|text\{ ?or ?\})/))) {
    const m = f.replace(/[.\s]+$/, "").match(/^\s*([a-zA-Z])\s*=([^=]+)$/);
    const v = m && value(m[2]);
    if (!m || v === null) continue;
    const [a, b] = sides.map((s) => value(s, { [m[1]]: v }));
    // The unknown must really be in the equation.
    if (a === null || b === null || sides.every((s) => value(s) !== null)) continue;
    if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))) return `${m[1]} = ${m[2].trim()}: ${equations[0].trim()}`;
  }
  return null;
}
