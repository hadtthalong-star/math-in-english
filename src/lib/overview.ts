import type { SkillScore } from "./tests";

/** What student_overview() returns for one student. */
export type Overview = {
  lessons: { id: string; title_en: string; title_vi: string; topic_en: string; topic_vi: string; open: number; done: number; completed: boolean; best: number | null; last_at: string | null }[];
  words: { learned: number; lessons: number; recent: { en: string; vi: string; lesson_id: string }[] };
  levels: { level: "word" | "sentence" | "paragraph"; right: number; total: number }[];
};
/** Levels with at least one checked answer, in the shape the skill bars use. */
export const levelScores = (o: Overview): SkillScore[] => o.levels.filter((l) => l.total).map((l) => ({ skill: l.level, points: l.right, max_points: l.total }));
