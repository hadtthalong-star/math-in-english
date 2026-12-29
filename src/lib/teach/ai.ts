import { z } from "zod";
import { blank, blockText } from "../import/text";
import { run } from "../lesson/ai";
import type { BankSection } from "./bank";
import { template, type Piece, type PlanKind, type PlanPart } from "./plan";
import { newKey } from "./question";
import { Question } from "./schema";
import type { SheetQuestion } from "./slides";
import { ENGLISH, LEVELS, MATHS, SHEETS, type Spec } from "./studio";

/** Drafts only: everything is saved as the teacher's own copy, marked as AI, and never sent to students from here. */
const Pieces = z.array(z.object({
  text: z.string().describe("Plain lines; start a list item with '- '. Empty when rows is used"),
  rows: z.array(z.array(z.string())).describe("A table, header row first; empty when text is used"),
}));
const Plan = z.object({ title: z.string(), parts: z.array(z.object({ key: z.string(), title: z.string(), pieces: Pieces })) });
const Part = z.object({ pieces: Pieces });
const Task = z.object({
  type: z.enum(["mcq", "truefalse", "numeric", "text", "open"]), prompt: z.string().describe("In English"), prompt_vi: z.string(),
  options: z.array(z.string()).describe("mcq only: the options in English"), options_vi: z.array(z.string()).describe("mcq only: the same options in Vietnamese, or empty when they hold no words"), unit: z.string(),
  answer: z.string().describe("mcq: index of the right option from 0. truefalse: true or false. numeric: only a number such as -3, 0.5 or 3/4. text: one or a few words. open: a model answer"),
  explanation: z.string().describe("Short worked solution in English"),
});
const Drafts = z.object({ intro: z.string(), questions: z.array(Task.extend({ based_on: z.string().describe("Label of the original exercise this one resembles, or empty") })) });
const Converted = z.object({ title: z.string().describe("Title of the worksheet in English"), intro: z.string(), questions: z.array(Task.extend({
  answer_given: z.boolean().describe("True only if the answer is printed in the source"), picture: z.boolean().describe("True if the question has a picture or diagram in the source") })) });

const clean = (list: z.infer<typeof Pieces>): Piece[] => list.flatMap((p): Piece[] => (p.rows.length ? [{ rows: p.rows.map((r) => p.rows[0].map((_, i) => r[i] ?? "")) }] : p.text.trim() ? [{ text: p.text.trim() }] : []));

/** What the original materials say about this lesson, shortened to a safe length. */
export const lessonMaterial = (list: BankSection[]) =>
  list.map((s) => ({ kind: s.kind, text: s.blocks.filter((b) => !blank(b)).map((b) => blockText(b, s.fixes)).join("\n").slice(0, 9000) }));

const TABLES = `Tables expected: competencies (Competency | Evidence in the lesson), knowledge (Idea | Relationship or interpretation), vocabulary (English | Vietnamese | Model sentence), difficulties (Difficulty | Teacher response), formative (Stage | Evidence of learning | Teacher action).
Put answers on lines of their own that begin with "Answers." or "Expected insight.", so that they can be hidden from students.`;

export async function draftPlan(kind: PlanKind, lesson: { grade: number; title: string }, request: string, minutes: number, material: unknown): Promise<{ title: string; parts: PlanPart[] }> {
  const base = template(kind);
  const what = kind === "lesson_plan"
    ? `Write a complete lesson plan of about ${minutes} minutes. Fill every part listed in "structure", using its key. After the part "investigation" (an overview of the phase) add parts with keys activity1, activity2 and so on, titled "Activity 1. …". Differentiated Practice has four labels on lines of their own: Foundation, Developing, Application, Challenge. Exit Ticket has short questions and a line "Answers.". Teacher Reflection has questions for the teacher.\n${TABLES}`
    : `Write a lesson segment plan of about ${minutes} minutes for one idea of the lesson. Fill every part listed in "structure", using its key. Parts step1 to step4 each hold one table with the two header cells given and one row: what the teacher says and students do (quote what the teacher says in “ ”), and the expected outcomes. Give the minutes in the titles of the steps.`;
  const out = await run(Plan, `${what}\nBuild on the original materials of the lesson below: its objectives, vocabulary, notation, examples and exercises come first; add your own only where they leave a gap. Teacher's request: see "request".`,
    { lesson, request, structure: base.map((p) => ({ key: p.key, title: p.title, group: p.group, table_header: p.pieces[0] && "rows" in p.pieces[0] ? p.pieces[0].rows[0] : undefined })), original_materials: material });
  const found = new Map(out.parts.map((p) => [p.key, p]));
  // The structure is ours, whatever comes back; a part the draft left out stays empty for the teacher.
  const parts = base.flatMap((p): PlanPart[] => {
    const got = found.get(p.key);
    const pieces = got ? clean(got.pieces) : [];
    const own = { ...p, title: got && /^step\d/.test(p.key) && got.title.toLowerCase().startsWith(p.title.slice(0, 6).toLowerCase()) ? got.title.slice(0, 200) : p.title, pieces: pieces.length ? pieces : p.pieces };
    const extra = p.key === "investigation" ? out.parts.filter((x) => /^activity\d$/.test(x.key)).map((x): PlanPart => ({ key: x.key, title: x.title.slice(0, 200), group: p.group, pieces: clean(x.pieces) })) : [];
    return [own, ...extra];
  });
  if (base.filter((p) => found.has(p.key)).length < base.length / 2) throw new Error("AI_FAILED");
  return { title: (out.title.trim() || lesson.title).slice(0, 300), parts };
}

export async function draftPart(plan: { title: string; grade: number }, part: { title: string; text: string }, request: string, outline: string): Promise<Piece[]> {
  const out = await run(Part, `Rewrite one part of a lesson plan as the teacher asks in "request". Keep the form of the part (list, table with the same header, or paragraphs) unless asked otherwise. Return only this part.\n${TABLES}`, { plan, part, request, rest_of_plan: outline.slice(0, 15000) });
  const pieces = clean(out.pieces);
  if (!pieces.length) throw new Error("AI_FAILED");
  return pieces;
}

type Wish = Pick<Spec, "sheet" | "count" | "maths" | "english" | "levels" | "lang" | "types" | "goals" | "request">;
const wishes = (o: Wish) => [
  `Kind of sheet: ${SHEETS[o.sheet][1]}.`, `Mathematical difficulty: ${MATHS[o.maths][2]}.`, `Difficulty of the English: ${ENGLISH[o.english][2]}. This is separate from the mathematics: hard mathematics may be asked in easy English.`,
  `Language level, spread evenly over: ${o.levels.map((l) => LEVELS[l][2]).join("; ")}.`,
  o.lang === "bilingual" ? "Fill prompt_vi, and options_vi where options hold words, with natural Vietnamese of the same meaning and the same numbers." : "Leave prompt_vi and options_vi empty.",
].join("\n");

/** A question whose answer cannot be marked keeps its text and becomes an open one without an answer, so nothing is lost and nothing is marked wrongly. */
function toQuestion(q: z.infer<typeof Task>, from: Partial<SheetQuestion>): SheetQuestion[] {
  const row = { ...q, options: q.type === "mcq" ? q.options : [], options_vi: q.type === "mcq" ? q.options_vi : [], unit: q.type === "numeric" ? q.unit : "", key: newKey(), ...from };
  const r = Question.safeParse(row);
  if (r.success) return [r.data];
  const open = Question.safeParse({ ...row, type: "open", prompt: [q.prompt, ...row.options.map((o, i) => `${"ABCDEFGH"[i]}. ${o}`)].join("\n"), prompt_vi: [q.prompt_vi, ...row.options_vi.map((o, i) => `${"ABCDEFGH"[i]}. ${o}`)].join("\n"), options: [], options_vi: [], unit: "", answer: "" });
  return open.success ? [open.data] : [];
}

/** New exercises in the manner of approved ones. `base`: exercises the teacher picked as models; empty means the whole worksheet. */
export async function draftSheet(lesson: { grade: number; title: string }, o: Wish, material: unknown, base: SheetQuestion[] = []): Promise<{ intro: string; questions: SheetQuestion[] }> {
  const models = base.map((q) => ({ label: q.label ?? "", type: q.type, prompt: q.prompt.replace(/\[\[image:[^\]]*\]\]/g, "[picture]"), options: q.options, answer: q.answer }));
  const out = await run(Drafts, `Write a worksheet of exactly ${o.count} questions for this lesson, from easier to harder.
${wishes(o)}
Question types to use: ${o.types.join(", ")}.
${o.goals.length ? 'Every question serves one of the objectives in "goals".' : ""}
${models.length ? 'Each question resembles one of the exercises in "models": same skill and form, other numbers or another context. Name it in based_on.' : "Follow the style, notation and vocabulary of the original worksheet and worked examples."}
Do not repeat an original question. Work out every answer yourself and check it before you write it. No question may depend on a picture.`, { lesson, goals: o.goals, request: o.request, models, original_materials: material });
  const labels = new Set(models.map((m) => m.label));
  const questions = out.questions.flatMap((q) => toQuestion(q, { origin: "ai", label: labels.has(q.based_on) ? q.based_on : "" })).slice(0, o.count);
  if (!questions.length) throw new Error("AI_FAILED");
  return { intro: out.intro.slice(0, 5000), questions };
}

type Files = Parameters<typeof run>[3];
export type Picture = { token: string; data?: string; mime?: "image/png" | "image/jpeg" | "image/gif" };
const plain = (s: string) => s.replace(/\$[^$]*\$/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** A Vietnamese worksheet, as text or as a scan, into English questions beside their Vietnamese original. */
export async function convertSheet(source: { text?: string; files?: Files; pictures?: Picture[] }, o: { grade: number; lesson: string; english: Spec["english"]; request: string }, words: { en: string; vi: string }[]): Promise<{ title: string; intro: string; questions: SheetQuestion[]; missing: string[] }> {
  // Pictures travel as short marks; the storage path would only cost tokens and could come back changed.
  const pics = source.pictures ?? [];
  const mark = (i: number) => `[[PIC${i + 1}]]`;
  const text = pics.reduce((s, p, i) => s.replaceAll(p.token, mark(i)), source.text ?? "");
  const shown = pics.flatMap((p, i) => (p.data && p.mime ? [{ type: "text" as const, text: `${mark(i)}:` }, { type: "image" as const, source: { type: "base64" as const, media_type: p.mime, data: p.data } }] : [])).slice(0, 20);
  const out = await run(Converted, `Convert a Vietnamese mathematics worksheet into English for a class that learns mathematics in English.
- Take every exercise, in order; leave none out and add none. An exercise with parts a), b), c) that have answers of their own becomes one question per part, each with the shared text in front.
- prompt_vi (and options_vi) is the original text copied exactly, mistakes included, with formulas in LaTeX. If the source is already in English, leave prompt_vi empty.
- prompt is its English version: the same mathematics and the same numbers, in the wording of an English school textbook, not word for word. Vietnamese decimal commas become points (2,5 → 2.5), and Vietnamese notation becomes English notation. Names of people and places may stay. Difficulty of the English: ${ENGLISH[o.english][2]}.
- Use the terms in "vocabulary" when they fit.
- answer: copy it if it is printed in the source (answer_given true); otherwise work it out and check it. If it depends on a picture you cannot see, or the source is unclear, leave it empty.
- A mark such as [[PIC1]] is a picture. Keep it on a line of its own in both prompt and prompt_vi, in the question it belongs to.
- intro: the general instructions at the top, in English; no name or class lines.`, { grade: o.grade, lesson: o.lesson, request: o.request, vocabulary: words, worksheet: text || "See the attached file." }, [...(source.files ?? []), ...shown]);
  const back = (s: string) => pics.reduce((x, p, i) => x.replaceAll(mark(i), `\n${p.token}\n`), s).replace(/\[\[PIC\d+\]\]/g, "").replace(/\n{2,}/g, "\n").trim();
  const questions = out.questions.flatMap((q) => toQuestion({ ...q, prompt: back(q.prompt), prompt_vi: back(q.prompt_vi) }, { origin: "translated", ai: q.answer_given ? [] : ["answer", "explanation"], picture: q.picture })).slice(0, 60);
  if (!questions.length) throw new Error("AI_FAILED");
  // What stands in the source but in no question is reported, so that a skipped exercise does not go unnoticed.
  const all = plain([out.intro, ...questions.flatMap((q) => [q.prompt, q.prompt_vi ?? "", ...q.options, ...(q.options_vi ?? []), q.answer, q.explanation])].join(" "));
  const missing = text.split("\n").filter((l) => { const p = plain(l.replace(/^\W*(?:bài(?: tập)?|câu|exercise|question)\s*\d+/iu, "").replace(/^\W*[a-hA-H][).]\s/, "")); return p.length > 12 && !/^\[\[PIC/.test(l) && !all.includes(p); });
  const lost = pics.filter((p) => !questions.some((q) => q.prompt.includes(p.token)));
  return { title: out.title.trim().slice(0, 300), intro: [back(out.intro), ...lost.map((p) => p.token)].filter(Boolean).join("\n").slice(0, 5000), questions, missing: missing.slice(0, 40).map((l) => l.trim().slice(0, 300)) };
}
