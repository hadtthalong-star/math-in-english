import { generate, type AnswerLink, type SourceSection } from "../lesson/generate";
import { splitExercises } from "../lesson/source";
import { IMAGE, imageTokens, inlineEquations, toPieces } from "./plan";
import { Question } from "./schema";
import type { SheetQuestion } from "./slides";

/** Picks questions. A picture shared by the parts of an exercise moves to the first part picked; where a diagram is spoken of but none is left, the question says so. */
export function pickQuestions(all: SheetQuestion[], keys: Set<string>): SheetQuestion[] {
  const group = (q: SheetQuestion) => `${q.section} ${q.label?.match(/\d+/)?.[0] ?? q.key}`;
  const tokens = (q: SheetQuestion) => q.prompt.split("\n").filter((l) => IMAGE.test(l.trim()));
  const picked = all.filter((q) => keys.has(q.key!));
  return picked.map((q) => {
    const mates = all.filter((x) => group(x) === group(q));
    const stay = picked.filter((x) => group(x) === group(q));
    const moved = stay[0] === q ? mates.filter((x) => !stay.includes(x)).flatMap(tokens).filter((l) => !stay.some((x) => tokens(x).includes(l))) : [];
    const alone = /\b(diagram|figure|picture)\b/i.test(q.prompt) && !mates.some((x) => tokens(x).length);
    return { ...q, prompt: [q.prompt, ...moved].join("\n"), ...(alone && { picture: true }) };
  });
}

/** The original worksheet as questions, with the answers of its own lesson in the answer key. Unmatched ones stay open without an answer. */
export function fromWorksheet(lesson: { no: number; title: string }, original: SourceSection & { assets: string[] }, keys: SourceSection[], links: AnswerLink[]): { intro: string; questions: SheetQuestion[]; lead: string[] } {
  const sheet = { ...original, blocks: inlineEquations(original.blocks, original.assets) };
  const { lead, exercises } = splitExercises(sheet.blocks, sheet.fixes);
  const pics = new Map(exercises.map((e) => [e.no, imageTokens(e.blocks, sheet.assets)]));
  // Some worksheets keep exercises in a table beside a picture. That text goes on top as it is, so nothing is lost.
  const top = toPieces(lead, sheet.fixes, sheet.assets).flatMap((x) => ("text" in x ? x.text : x.rows.flat().join("\n")).split("\n")).filter((l) => l.trim() && !/^\W*(?:\d+\.\s*)?worksheet\W*$/i.test(l));
  // A picture printed above the first exercise belongs to that exercise.
  const above = exercises.length ? top.filter((l) => IMAGE.test(l.trim())) : [];
  const intro = top.filter((l) => !above.includes(l)).join("\n").slice(0, 5000);
  const questions: SheetQuestion[] = generate(lesson, [{ ...sheet, kind: "worksheet" }], keys, links).slice(0, 60).map((i, n) => {
    const own = [...(n ? [] : above), ...(pics.get(i.exercise ?? -1) ?? [])];
    pics.delete(i.exercise ?? -1);
    const q: SheetQuestion = { type: i.type as SheetQuestion["type"], prompt: [i.prompt_en, ...own].join("\n"), options: i.options ?? [], unit: i.unit ?? "", answer: i.answer, explanation: i.explanation_en ?? "", key: `${sheet.id.slice(0, 8)}-${i.source_key}`.slice(0, 40), origin: "source", section: sheet.id, label: `Exercise ${i.exercise ?? ""}${i.part ?? ""}` };
    return Question.safeParse(q).success ? q : { ...q, type: "open" as const, options: [], unit: "", prompt: q.prompt.slice(0, 5000) };
  });
  return questions.length || !intro ? { intro, questions, lead: above } : { intro: "", lead: [], questions: [{ type: "open" as const, prompt: intro, options: [], unit: "", answer: "", explanation: "", key: `${sheet.id.slice(0, 8)}-all`, origin: "source" as const, section: sheet.id, label: "Worksheet" }] };
}
