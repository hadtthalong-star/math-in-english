/** Choices of the Worksheet Studio: Vietnamese label, English label and, where AI needs it, what is meant. */
export const MODES = { source: ["Chọn bài từ phiếu gốc", "Pick from the original"], similar: ["AI tạo bài tương tự", "AI writes similar ones"], convert: ["Chuyển phiếu tiếng Việt sang tiếng Anh", "Convert a Vietnamese worksheet"] } as const;
export const SHEETS = { classwork: ["Luyện tập trên lớp", "Classwork"], homework: ["Bài tập về nhà", "Homework"], review: ["Ôn tập", "Review"], quiz: ["Kiểm tra ngắn", "Short quiz"], exit: ["Phiếu cuối giờ", "Exit ticket"] } as const;
export const MATHS = {
  basic: ["Nhận biết", "Basic", "basic: recognise and apply one rule in one step"], standard: ["Thông hiểu", "Standard", "standard: two or three familiar steps"],
  applied: ["Vận dụng", "Applied", "applied: several steps or a real context"], advanced: ["Vận dụng cao", "Advanced", "advanced: unfamiliar problems that need a strategy, still within the curriculum of the grade"], mixed: ["Tăng dần", "Mixed", "mixed: from basic at the start to applied at the end"],
} as const;
export const ENGLISH = {
  easy: ["Dễ", "Easy", "easy (CEFR A1 to A2): short sentences, present tense, common words, only the key mathematical terms"], medium: ["Vừa", "Medium", "medium (CEFR A2 to B1): normal textbook sentences"], hard: ["Khó", "Hard", "hard (CEFR B1 to B2): longer texts, linking words, reasons to be explained"],
} as const;
export const LEVELS = {
  word: ["Word: từ và cụm từ", "Word level", "word level (terms, matching or completing one word, reading notation)"], sentence: ["Sentence: câu", "Sentence level", "sentence level (tasks of one sentence, completing or judging a sentence)"],
  paragraph: ["Paragraph: đoạn văn", "Paragraph level", "paragraph level (word problems of several sentences, writing out a solution or a reason)"],
} as const;
export type Level = keyof typeof LEVELS;
export const TYPES = ["numeric", "mcq", "truefalse", "text", "open"] as const;

export type Spec = {
  mode: keyof typeof MODES; grade: number; lesson: string; sheet: keyof typeof SHEETS; count: number; maths: keyof typeof MATHS; english: keyof typeof ENGLISH;
  levels: Level[]; lang: "en" | "bilingual"; types: (typeof TYPES)[number][]; goals: string[]; request: string;
};
/** What is stored with the worksheet. `ask` recognises the same request, so AI is not called twice for it. */
export type StoredSpec = Partial<Spec> & { ask?: string; missing?: string[]; file?: string };

/** Rough level of an original exercise, by how much there is to read; the documents do not state one. */
export function levelOf(prompt: string): Level {
  const words = prompt.replace(/\[\[image:[^\]]*\]\]/g, " ").replace(/\$[^$]*\$/g, " ").match(/\p{L}{2,}/gu)?.length ?? 0;
  return words <= 6 ? "word" : words <= 25 ? "sentence" : "paragraph";
}
