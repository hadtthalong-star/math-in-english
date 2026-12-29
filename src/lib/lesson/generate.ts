import { itemsOf } from "../import/classify";
import type { Fixes } from "../import/text";
import type { Block, Kind } from "../import/types";
import { keyFor, keyRows, marking, pairUp, type Marking } from "./source";
import type { Step } from "./steps";

export type SourceSection = { id: string; kind: Kind; blocks: Block[]; fixes: Fixes };
export type AnswerLink = { worksheet_id: string; key_id: string; key_at: string };
export type NewItem = {
  section_id: string; source_key: string; step: Step; type: string; exercise?: number; part?: string; prompt_en: string;
  options?: string[]; unit?: string; answer: string; explanation_en?: string; notes?: string[]; position: number;
};

/** Same order every time for the same input, so building again gives the same questions. */
export function shuffle<X>(list: X[], seed: string): X[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1540483477) + 1;
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type Word = { en: string; vi: string; ex: string };
const line = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Activities taken straight from approved sections: nothing here is invented. */
export function generate(lesson: { no: number; title: string }, sections: SourceSection[], keys: SourceSection[], links: AnswerLink[] = []): NewItem[] {
  const out: NewItem[] = [];
  const choose = (section: string, step: Step, key: string, prompt: string, right: { text: string; note: string }, wrong: { text: string; note: string }[], explanation: string) => {
    const others = wrong.filter((w, i) => w.text && w.text !== right.text && wrong.findIndex((x) => x.text === w.text) === i);
    if (!right.text || others.length < 2) return;
    const options = shuffle([right, ...shuffle(others, key).slice(0, 3)], `${key}!`);
    out.push({ section_id: section, source_key: key, step, type: "mcq", prompt_en: prompt, options: options.map((o) => o.text), notes: options.map((o) => (o === right ? "" : o.note)), answer: String(options.indexOf(right)), explanation_en: explanation, position: out.length });
  };

  for (const s of sections.filter((x) => x.kind === "vocabulary")) {
    const words: Word[] = itemsOf("vocabulary", s.blocks, s.fixes).map((x) => ({ en: line(x.en), vi: line(x.vi), ex: line(x.ex) })).filter((w) => w.en && w.vi);
    words.forEach((w, i) => {
      // Meanings that overlap ("tổng thể, toàn bộ" and "tổng cộng, toàn bộ") would both be right.
      const senses = (s: string) => s.toLowerCase().split(/[,;/]/).map((x) => x.trim()).filter(Boolean);
      const others = words.filter((x) => x !== w && !senses(x.vi).some((m) => senses(w.vi).includes(m)));
      choose(s.id, "words", `w${i + 1}`, `What does **${w.en.replaceAll("*", "")}** mean?`, { text: w.vi, note: "" }, others.map((x) => ({ text: x.vi, note: `${x.vi} = ${x.en}` })), `${w.en} = ${w.vi}.${w.ex ? ` ${w.ex}` : ""}`);
      const term = w.en.replace(/\s*\((?:n|v|adj|adv)\.?\)/gi, "").split(/[/(;]/)[0].trim();
      if (term.length < 3 || term.includes("$")) return;
      const gap = new RegExp(`(?<![\\p{L}\\p{N}-])${esc(term)}(?![\\p{L}\\p{N}-])`, "iu");
      if (!gap.test(w.ex)) return;
      // Leave out words that share a stem or stand in the same sentence: they could also be right.
      const safe = others.filter((x) => { const a = x.en.toLowerCase(), b = term.toLowerCase(); return !a.includes(b) && !b.includes(a) && !w.ex.toLowerCase().includes(a); });
      choose(s.id, "sentences", `c${i + 1}`, `Complete the sentence: ${w.ex.replace(gap, "______")}`, { text: term, note: "" }, safe.map((x) => ({ text: x.en, note: `${x.en} = ${x.vi}` })), w.ex);
    });
  }
  for (const s of sections.filter((x) => x.kind === "notation")) {
    const rows = itemsOf("notation", s.blocks, s.fixes).map((x) => ({ sign: line(x.notation), read: line(x.read) })).filter((x) => x.sign && x.read);
    rows.forEach((r, i) => choose(s.id, "notation", `n${i + 1}`, `How do you read ${r.sign}?`, { text: r.read, note: "" }, rows.filter((x) => x !== r && x.sign !== r.sign).map((x) => ({ text: x.read, note: `${x.sign}: ${x.read}` })), `${r.sign}: ${r.read}`));
  }

  const rows = keys.flatMap((k) => keyRows(k.blocks, k.fixes).map((r) => ({ ...r, key: k.id })));
  const sheets = sections.filter((x) => x.kind === "worksheet");
  sheets.forEach((s, n) => {
    // The stored link decides; it may have been corrected by a teacher.
    const link = links.find((l) => l.worksheet_id === s.id);
    const row = link ? rows.find((r) => r.key === link.key_id && r.at === link.key_at) : keyFor(rows, lesson.no, lesson.title);
    for (const { exercise: e, answer: whole, parts } of pairUp(s.blocks, s.fixes, row)) {
      const add = (part: string, prompt: string, answer: string, several = false) => {
        let m: Marking = several ? { type: "open", answer, unit: "", options: [] } : marking(answer);
        // One blank and one or two plain words to put in it: a computer can compare those.
        const word = answer.trim().replace(/[.,;]+$/, "");
        if (m.type === "open" && !several && prompt.match(/_{3,}|\.{5,}|…{2,}/g)?.length === 1 && /^[a-z][a-z'-]*(?: [a-z'-]+){0,2}$/i.test(word)) m = { type: "text", answer: word, unit: "", options: [] };
        out.push({
          section_id: s.id, source_key: `${n ? `s${n + 1}` : ""}ex${e.no}${part}`, step: "practice", type: m.type, exercise: e.no, part, prompt_en: (prompt || `Exercise ${e.no}`).slice(0, 5000),
          options: m.options, unit: m.unit, answer: m.answer, explanation_en: m.type === "open" ? "" : answer, position: out.length,
        });
      };
      if (parts.length) e.parts.forEach((p, i) => add(p.label, [e.intro, p.text].filter(Boolean).join("\n\n"), parts[i]));
      // The key does not follow the parts one by one: keep the exercise whole rather than pair answers wrongly.
      else add("", [e.intro, ...e.parts.map((p) => `${p.label}) ${p.text}`)].filter(Boolean).join("\n\n"), whole, e.parts.length > 0);
    }
  });
  return out;
}
