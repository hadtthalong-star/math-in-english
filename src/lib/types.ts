export type Role = "student" | "teacher" | "admin";
export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  grade: number | null;
  active: boolean;
};
export type QuestionType = "mcq" | "truefalse" | "numeric" | "text" | "open";
export type Skill = "word" | "sentence" | "paragraph" | "math";
export type Question = {
  id: string;
  topic_id: string;
  lesson_id: string | null;
  skill: Skill;
  unit: string;
  /** Where an original question comes from; empty when a teacher wrote it. */
  source_label: string;
  type: QuestionType;
  prompt_en: string;
  prompt_vi: string;
  options: string[];
  difficulty: number;
  practice: boolean;
};
export type Criterion = { en: string; vi: string; max: number };
/** Vietnamese wording when there is one. */
export const criterionName = (c: Criterion, t: (vi: string, en: string) => string) => t(c.vi || c.en, c.en);
export type WorkFile = { path: string; name: string };
export type Vocab = { term_en: string; ipa: string; meaning_vi: string; example_en: string };

export const GRADES = [6, 7, 8, 9] as const;
export const rubricTotal = (r: Criterion[]) => r.reduce((sum, c) => sum + c.max, 0);
/** Vietnamese ten-point mark. */
export const outOfTen = (score: number, max: number) => (max ? Math.round((score / max) * 100) / 10 : 0);
