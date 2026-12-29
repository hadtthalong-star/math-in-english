/** Structured content taken from a source file. `at` is the position in that file. */
export type Run =
  | { t: "x"; s: string; b?: 1; i?: 1; u?: 1; v?: "sup" | "sub" }
  /** Formula: `tex` for display, `src` is the untouched OMML from the file. */
  | { t: "m"; tex: string; src?: string; d?: 1 }
  /** Picture: `name` in the source's media folder, `crop` = left, top, right, bottom fractions. */
  | { t: "i"; name: string; w: number; h: number; alt?: string; crop?: [number, number, number, number]; eq?: 1 }
  | { t: "br" };
export type Para = { k: "p"; at: string; runs: Run[]; h?: 1 | 2; mark?: string; lvl?: number };
export type Cell = { blocks: Block[]; cs?: number; rs?: number };
export type Table = { k: "t"; at: string; rows: Cell[][] };
export type Block = Para | Table;

export type Flag = { code: FlagCode; level: "error" | "warn"; at: string; detail: string };
export type Doc = {
  blocks: Block[];
  /** Page of each top-level block; empty for Word files, where the table of contents is used instead. */
  pages: number[];
  flags: Flag[];
  media: Map<string, { data: Uint8Array; mime: string }>;
};

export const KINDS = [
  "objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet", "useful_language",
  "answer_key", "lesson_plan", "segment_plan", "mini_project", "other",
] as const;
export type Kind = (typeof KINDS)[number];

export type Item = Record<string, string | number>;
export type Section = {
  kind: Kind;
  chapter_no: number | null;
  chapter_title: string;
  lesson_no: number | null;
  lesson_title: string;
  title: string;
  at_from: string;
  at_to: string;
  page: number;
  blocks: Block[];
  items: Item[];
  flags: Flag[];
  /** Worksheets only: the row of the answer key that belongs to this lesson. */
  link?: { key: Section; at: string };
};

export const FLAGS = {
  math_convert: ["Công thức có thành phần chưa chuyển được", "Part of a formula could not be converted"],
  math_render: ["Công thức không hiển thị được", "A formula cannot be displayed"],
  math_gap: ["Công thức có chỗ trống", "A formula has an empty slot"],
  false_equality: ["Phép tính có vẻ không đúng", "A calculation does not seem to be right"],
  answer_clash: ["Đáp án không thỏa mãn phương trình trong đề", "The answer does not satisfy the equation"],
  ole_equation: ["Công thức MathType, đang hiển thị dạng ảnh", "MathType formula, shown as a picture"],
  image_missing: ["Ảnh không đọc được", "A picture could not be read"],
  shape: ["Hình vẽ bằng Word chưa lấy được", "A Word drawing could not be extracted"],
  textbox: ["Nội dung nằm trong hộp chữ, có thể sai vị trí", "Text came from a text box and may be out of place"],
  figure: ["Hình trong bản scan chưa được cắt ra", "A figure in the scan was not cut out"],
  ocr_uncertain: ["AI Vision không chắc về đoạn này", "AI Vision is unsure about this passage"],
  deleted_text: ["Có đoạn đã bị xóa bằng Track Changes", "Text was deleted with Track Changes"],
  raw_latex: ["Còn mã LaTeX chưa thành công thức", "Raw LaTeX left in the text"],
  system_line: ["Hệ phương trình bị viết trên một dòng", "A system of equations is written on one line"],
  odd_char: ["Có ký tự lạ", "Unreadable character"],
  unit_power: ["Số mũ của đơn vị có thể bị mất", "A unit may have lost its exponent"],
  missing_meaning: ["Từ vựng thiếu nghĩa tiếng Việt", "A word has no Vietnamese meaning"],
  missing_example: ["Từ vựng thiếu câu ví dụ", "A word has no example sentence"],
  no_items: ["Không nhận ra bảng đúng cấu trúc", "The expected table was not found"],
  odd_header: ["Tiêu đề bảng khác mẫu", "The table header differs from the template"],
  missing_section: ["Thiếu mục so với mẫu", "A section of the template is missing"],
  title_mismatch: ["Tên hoặc số bài không khớp với phần bài học", "The lesson name or number does not match"],
  lesson_unknown: ["Chưa xác định được bài học", "The lesson could not be identified"],
  chapter_unknown: ["Chưa xác định được chương", "The chapter could not be identified"],
  grade_mismatch: ["Khối lớp trong tệp khác khối đã chọn", "The grade in the file differs from the one chosen"],
  key_missing: ["Có bài tập chưa có đáp án", "Some exercises have no answer"],
  unclassified: ["Nội dung chưa phân loại được", "Content that could not be classified"],
  duplicate: ["Mục bị lặp trong cùng một bài", "The section appears twice in this lesson"],
  reviewer: ["Người duyệt ghi chú", "Reviewer's note"],
} satisfies Record<string, [string, string]>;
export type FlagCode = keyof typeof FLAGS;
