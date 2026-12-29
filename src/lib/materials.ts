import { FLAGS, type FlagCode, type Kind } from "./import/types";
import type { T } from "./lang";

export const KIND_LABEL: Record<Kind, [string, string]> = {
  objective: ["Mục tiêu", "Objective"],
  vocabulary: ["Từ vựng", "Key vocabulary"],
  notation: ["Cách đọc ký hiệu", "How to read mathematical notation"],
  expressions: ["Mẫu câu Toán học", "Useful mathematical expressions"],
  worked_examples: ["Ví dụ có lời giải", "Worked examples"],
  worksheet: ["Phiếu bài tập", "Worksheet"],
  useful_language: ["Ngôn ngữ hữu ích", "Useful language"],
  answer_key: ["Đáp án", "Answer key"],
  lesson_plan: ["Giáo án", "Lesson plan"],
  segment_plan: ["Kế hoạch phân đoạn", "Lesson segment plan"],
  mini_project: ["Mini Project", "Mini project"],
  other: ["Chưa phân loại", "Not classified"],
};
export const STAFF_ONLY: Kind[] = ["answer_key", "lesson_plan", "segment_plan"];

export type FlagRow = { id: string; code: FlagCode; level: "error" | "warn"; at: string; detail: string; resolved_at: string | null };

/** "12.r3c2.1" -> "đoạn 12, hàng 3, cột 2"; "p5.2" -> "trang 5, đoạn 2". */
export function place(at: string, t: T): string {
  if (!at) return "";
  const scan = at.match(/^p(\d+)\.(\d+)/);
  const head = scan ? t(`trang ${scan[1]}, đoạn ${scan[2]}`, `page ${scan[1]}, block ${scan[2]}`) : t(`đoạn ${at.match(/^\d+/)?.[0]}`, `block ${at.match(/^\d+/)?.[0]}`);
  const cell = at.match(/\.r(\d+)(?:c(\d+))?/);
  return head + (cell ? t(`, hàng ${cell[1]}${cell[2] ? `, cột ${cell[2]}` : ""}`, `, row ${cell[1]}${cell[2] ? `, column ${cell[2]}` : ""}`) : "") + (at.includes(".box") ? t(", hộp chữ", ", text box") : "");
}

export function flagText(f: Pick<FlagRow, "code" | "detail">, t: T): { title: string; detail: string } {
  const title = t(...(FLAGS[f.code] ?? [f.code, f.code]));
  if (f.code !== "missing_section") return { title, detail: f.detail };
  const [chapter, lesson, kind] = f.detail.split("|");
  return { title, detail: `${t(...KIND_LABEL[kind as Kind])}, ${lesson ? t(`Bài ${lesson}, `, `Lesson ${lesson}, `) : ""}${t(`Chương ${chapter}`, `Chapter ${chapter}`)}` };
}
