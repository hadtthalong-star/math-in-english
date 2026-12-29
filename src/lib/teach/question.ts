import { answerClash, falseEquality } from "../import/formula";
import { parseInline, validMath } from "../mathtext";
import type { SheetQuestion } from "./slides";

/** Numbers the database can grade: -3; 0,5; 3/4; 2 1/2. */
const NUMBER = /^[+\-−]?\d{1,9}(?:[.,]\d{1,9})?$|^[+\-−]?\d{1,9}\s*\/\s*0*[1-9]\d{0,8}$|^[+\-−]?\d{1,9}\s+\d{1,9}\s*\/\s*0*[1-9]\d{0,8}$/;
/** Whether the answer has the form its type of question needs. */
export const answerValid = (q: Pick<SheetQuestion, "type" | "options" | "answer">) => ({
  mcq: q.options.length >= 2 && /^\d$/.test(q.answer) && Number(q.answer) < q.options.length,
  truefalse: ["true", "false"].includes(q.answer), numeric: NUMBER.test(q.answer), text: /[\p{L}\p{N}]/u.test(q.answer), open: true,
})[q.type];

export const byAi = (q: Pick<SheetQuestion, "origin" | "ai">) => q.origin === "ai" || q.origin === "translated" || Boolean(q.ai?.length);

/** Origin is decided here, not by the browser: known questions keep theirs, everything else was written by the teacher. */
export function keepOrigin(old: SheetQuestion[], now: SheetQuestion[]): SheetQuestion[] {
  const by = new Map(old.filter((q) => q.key).map((q) => [q.key, q]));
  const used = new Set<string>();
  return now.map((q) => {
    const was = q.key && !used.has(q.key) ? by.get(q.key) : undefined;
    used.add(q.key ?? "");
    const ai = [...new Set([...(was?.ai ?? []), ...(q.ai ?? [])])];
    if (!was) return { ...q, key: newKey(), origin: "teacher", section: "", label: "", edited: false, picture: false, ai };
    const edited = Boolean(was.edited) || was.prompt !== q.prompt || was.options.join("\0") !== q.options.join("\0");
    return { ...q, key: was.key, origin: was.origin ?? "teacher", section: was.section ?? "", label: was.label ?? "", picture: Boolean(was.picture), edited, ai };
  });
}
/** Whether this answer can be used for the type of question. */
export const answerFits = (q: SheetQuestion, answer: string) => q.prompt.trim() !== "" && q.options.every((o) => o.trim()) && answer.length <= 5000 && answerValid({ ...q, answer: answer.trim() });
export const newKey = () => crypto.randomUUID().slice(0, 13);

export type Issue = "no_answer" | "bad_math" | "wrong_sum" | "clash" | "no_vi" | "numbers" | "no_picture";
const digits = (s: string) => (s.replace(/\[\[image:[^\]]*\]\]/g, "").replace(/(\d)(?:[.,\s]|\\ |\{,\}|\\,)(?=\d)/g, "$1").match(/\d+/g) ?? []).sort().join();
/** Points for the teacher to look at. None of them is certain to be a mistake, so none is corrected here. */
export function issues(q: SheetQuestion, both = false): Issue[] {
  const out: Issue[] = [];
  const maths = [q.prompt, q.prompt_vi ?? "", ...q.options, q.answer, q.explanation].flatMap((s) => parseInline(s).filter((p) => p.kind === "math").map((p) => p.value));
  if (!q.answer.trim()) out.push("no_answer");
  if (maths.some((m) => !validMath(m)) || [q.prompt, q.explanation].some((s) => (s.replaceAll("\\$", "").split("$").length - 1) % 2)) out.push("bad_math");
  if (parseInline(q.explanation).some((p) => p.kind === "math" && falseEquality(p.value))) out.push("wrong_sum");
  const name = q.type === "numeric" && q.unit.match(/^([a-zA-Z]) =$/)?.[1];
  if (q.answer && answerClash(q.prompt, name ? `$${name} = ${q.answer}$` : q.answer)) out.push("clash");
  if (both && !q.prompt_vi?.trim()) out.push("no_vi");
  if (q.prompt_vi?.trim() && digits(q.prompt) !== digits(q.prompt_vi)) out.push("numbers");
  if (q.picture && !q.prompt.includes("[[image:")) out.push("no_picture");
  return out;
}
