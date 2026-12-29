import type { T } from "./lang";
import type { QuestionType, Skill } from "./types";

export const KINDS = ["placement", "lesson", "chapter", "progress", "exit"] as const;
export type TestKind = (typeof KINDS)[number];
type KindInfo = { name: string; vi: string; en: string; minutes: number };
export const KIND: Record<TestKind, KindInfo> = {
  placement: { name: "Placement Test", vi: "Kiểm tra đầu vào, xem mức hiện tại ở từng kĩ năng", en: "Where each student starts, skill by skill", minutes: 45 },
  lesson: { name: "Lesson Test", vi: "Kiểm tra một bài học", en: "Checks one lesson", minutes: 15 },
  chapter: { name: "Chapter Test", vi: "Kiểm tra cuối chương", en: "Checks a whole chapter", minutes: 45 },
  progress: { name: "Progress Test", vi: "Kiểm tra tiến bộ qua nhiều bài hoặc nhiều chương", en: "Progress over several lessons or chapters", minutes: 30 },
  exit: { name: "Exit Ticket", vi: "Vài câu cuối tiết, xem học sinh nắm được gì", en: "A few questions at the end of a lesson", minutes: 5 },
};
export const isKind = (s: unknown): s is TestKind => KINDS.includes(s as TestKind);

export const SKILLS = ["word", "sentence", "paragraph", "math"] as const satisfies readonly Skill[];
export const SKILL: Record<Skill, [vi: string, en: string]> = {
  word: ["Word: từ vựng, kí hiệu", "Word: terms and symbols"],
  sentence: ["Sentence: mẫu câu", "Sentence: expressions"],
  paragraph: ["Paragraph: đọc hiểu, trình bày", "Paragraph: reading and writing"],
  math: ["Mathematical Competency: năng lực Toán", "Mathematical Competency"],
};
export const SKILL_SHORT: Record<Skill, string> = { word: "Word", sentence: "Sentence", paragraph: "Paragraph", math: "Maths" };
export const typeName = (type: QuestionType, t: T) => ({
  mcq: t("Trắc nghiệm", "Multiple choice"), truefalse: t("Đúng / Sai", "True / False"), numeric: t("Điền số", "Number"),
  text: t("Trả lời ngắn", "Short answer"), open: t("Tự luận", "Written answer"),
})[type];

export type SkillScore = { skill: Skill; points: number; max_points: number };
/** Adds up points per skill; a skill that was not tested is left out rather than shown as zero. */
export function bySkill(rows: { skill: Skill; points: number | null; max_points: number | null }[]): SkillScore[] {
  return SKILLS.flatMap((skill) => {
    const own = rows.filter((r) => r.skill === skill && r.points !== null && r.max_points);
    return own.length ? [{ skill, points: own.reduce((n, r) => n + Number(r.points), 0), max_points: own.reduce((n, r) => n + Number(r.max_points), 0) }] : [];
  });
}
export const percent = (s: { points: number; max_points: number }) => (s.max_points ? Math.round((s.points / s.max_points) * 100) : 0);
/** From 80%: secure; from 50%: developing. */
export const level = (pct: number, t: T) => (pct >= 80 ? t("Vững", "Secure") : pct >= 50 ? t("Đang tiến bộ", "Developing") : t("Cần luyện thêm", "Needs practice"));
