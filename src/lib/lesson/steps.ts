export const STEPS = ["objectives", "words", "notation", "sentences", "paragraph", "practice", "test"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, [string, string]> = {
  objectives: ["Mục tiêu bài học", "Learning objectives"],
  words: ["Từ vựng", "Word level"],
  notation: ["Kí hiệu Toán học", "Math notation"],
  sentences: ["Mẫu câu", "Sentence level"],
  paragraph: ["Đoạn văn và lời giải", "Paragraph level"],
  practice: ["Luyện tập", "Practice"],
  test: ["Kiểm tra cuối bài", "Lesson test"],
};

export type Item = {
  id: string; section_id: string | null; step: Step; type: string; exercise: number | null; part: string; prompt_en: string; prompt_vi: string;
  options: string[]; unit: string; hint_en: string; hint_vi: string; ai: boolean; approved: boolean;
};
export const ITEM_COLUMNS = "id, section_id, step, type, exercise, part, prompt_en, prompt_vi, options, unit, hint_en, hint_vi, ai, approved";

/** What probably went wrong, recognised by comparing the answer with the right one. */
export const MISTAKES: Record<string, [string, string]> = {
  not_number: ["Câu này cần một số, ví dụ -3; 0,5 hoặc 3/4.", "This needs a number, such as -3, 0.5 or 3/4."],
  sign: ["Đúng độ lớn nhưng sai dấu. Xem lại quy tắc dấu.", "The size is right but the sign is wrong. Check the sign rules."],
  reciprocal: ["Em đang viết số nghịch đảo: tử và mẫu bị đổi chỗ.", "This is the reciprocal: the numerator and denominator are swapped."],
  place: ["Sai lệch 10, 100 hoặc 1000 lần. Xem lại dấu phẩy thập phân, đơn vị hoặc phần trăm.", "You are out by a factor of 10, 100 or 1000. Check the decimal point, the unit or the percentage."],
  close: ["Rất gần. Xem lại phép tính cuối hoặc cách làm tròn.", "Very close. Check the last calculation or the rounding."],
};

/** An answer drafted for a question that has none, when nothing else was drafted with it. */
export const draftAnswer = (key: { answer: string; suggestion: { answer: string } | null } | null | undefined) =>
  key && !key.answer && key.suggestion?.answer && Object.entries(key.suggestion).every(([k, v]) => k === "answer" || !v) ? key.suggestion.answer : undefined;
