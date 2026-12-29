import { paras, paraText, type Fixes } from "./text";
import type { Block, FlagCode } from "./types";

type Text = [vi: string, en: string];
/** `swap`: pieces of the original paragraph and what replaces them. `why` is set when the original itself is wrong, not only damaged. */
export type Correction = { at: string; swap: [from: string, to: string][]; why?: Text };
export type Corrections = {
  /** Fingerprint of the Word file: positions are only right for this one. */
  sha256: string;
  /** The same book as PDF; `shift` is what to add to a printed page number to get the page of the file. */
  pdf: { sha256: string; shift: number };
  fixes: Correction[];
  /** Section that starts at `from` belongs here. */
  place: { from: string; chapter: number; lesson: number | null; why: Text }[];
  /** Notes that need no change. Without `at`, every note of that kind on a section. */
  settle: { code: FlagCode; at?: string; why: Text }[];
  /** Left to a teacher. */
  ask: Text[];
};

const F = String.raw;
const sys = (a: string, b: string) => F`$\begin{cases}${a}\\${b}\end{cases}$`;
/** The program that stored the Word equation lost the brace and the line break. */
const broken = (at: string, a: string, b: string, tail = "\\ "): Correction => ({ at, swap: [[F`$\{${a}\ ${b}${tail}$`, sys(a, b)]] });
const wrong = (vi: string, en: string): Text => [vi, en];
const PDF_SAME = wrong("Đã so với PDF: nội dung đúng vị trí.", "Compared with the PDF: the content is in the right place.");
const BY_NAME = wrong("Tài liệu đánh số lại; hệ thống đã ghép đúng theo tên bài.", "The file numbers these differently; they were matched by lesson name.");
const LIST = wrong("Đây là bảng liệt kê giáo án mẫu, không phải nội dung bài học nên không xuất bản.", "This is a list of sample lesson plans, not lesson content, so it is not published.");

/** Prepared by comparing the Word files with the PDFs and by working through every answer. A teacher applies them. */
const ALL: Corrections[] = [
  {
    sha256: "afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a",
    pdf: { sha256: "f4bd9ec3dafb84eaec1b5c23d305efd13ffe78bb22ae5e9e7e893e96c3f53782", shift: 1 },
    fixes: [
      { at: "759.r2c2.3", swap: [["d) 8, 9, 12", "c) 8, 9, 12"]], why: wrong("Ghi nhầm d) thay cho c).", "Labelled d) instead of c).") },
      { at: "2495.r1c1.1", swap: [["30", "TEACHER AND STUDENTS’ ACTIVITIES"]], why: wrong("Tiêu đề cột bị ghi thành “30” (PDF cũng vậy).", "The column heading reads “30” (also in the PDF).") },
    ],
    place: [],
    settle: [{ code: "title_mismatch", why: BY_NAME }, { code: "odd_header", at: "2495", why: wrong("Đã sửa tiêu đề cột.", "The column heading was corrected.") }],
    ask: [],
  },
  {
    sha256: "d3cdd8cb437068f00fad4f4224ab37833fcc793ce7a916b7f2bcea3f6a0dcac6",
    pdf: { sha256: "95ea138674014d0b8fee3044596e74193cb5c6905b90ead8d3bb19194363f114", shift: 0 },
    fixes: [
      { at: "1278.r5c1.1", swap: [["ax^m : bx^n = (a/b)x^(m-n)", F`$ax^{m}:bx^{n}=\frac{a}{b}x^{m-n}$`]] },
      { at: "1275.r12c3.1", swap: [["ax^m", "$ax^{m}$"], ["bx^n", "$bx^{n}$"], ["m ≥ n", F`$m\ge n$`]] },
      { at: "267.r5c2.6", swap: [["Selena is wrong", "Alex is wrong"]], why: wrong("Đề nói về Alex, đáp án ghi Selena.", "The exercise is about Alex, the key says Selena.") },
      { at: "407.r2c2.2", swap: [[F`$-2.2727\ldots$ (repeating, period 27)`, F`$-0.0857142857\ldots$ (repeating, period 857142)`]], why: wrong("$-\\frac{3}{35}=-0.0(857142)$; $-2.2727…$ là của một phân số khác.", "$-\\frac{3}{35}=-0.0(857142)$; $-2.2727…$ belongs to another fraction.") },
      { at: "1789.r3c2.6", swap: [["20 m$^{\\text{2}}$", F`$20+2\sqrt{3}\approx 23.5$ m$^{\text{2}}$`]], why: wrong("Thiếu diện tích hai mặt tam giác đều cạnh 2 m mà đề yêu cầu.", "The two triangular ends that the question asks for were left out.") },
    ],
    place: [{ from: "1813", chapter: 3, lesson: 8, why: wrong("Góc đối đỉnh được dạy ở Bài 8.", "Vertical angles are taught in Lesson 8.") }],
    settle: [
      ...["442.r1c2.1", "526", "752", "753"].map((at) => ({ code: "textbox" as const, at, why: PDF_SAME })),
      { code: "math_gap", at: "1810.r2c1.3", why: wrong("Đúng như bản gốc: dòng này giới thiệu riêng kí hiệu căn.", "As in the original: the line introduces the root sign by itself.") },
      { code: "unclassified", at: "1861", why: LIST },
      { code: "raw_latex", at: "1278.r5c1.1", why: PDF_SAME }, { code: "raw_latex", at: "1275.r12c3.1", why: PDF_SAME },
    ],
    ask: [],
  },
  {
    sha256: "756444b0976f48899e06ac026f45934fa634a2c6adce77f4c803bdb0aed9c933",
    pdf: { sha256: "801305fe23002129baca69957d8f5841c5ba382b82b777b161391c5c3ba96174", shift: 0 },
    fixes: [
      { at: "605.r3c3.2", swap: [["48xy^{2}", "48x"]], why: wrong("$3\\cdot x\\cdot 4^{2}=48x$; đề không có biến y.", "$3\\cdot x\\cdot 4^{2}=48x$; there is no y in the question.") },
      { at: "605.r4c3.7", swap: [["c) $0$", F`c) $\frac{2}{27}$`]], why: wrong("$x^{3}+\\frac{1}{27}-\\left(x^{3}-\\frac{1}{27}\\right)=\\frac{2}{27}$.", "$x^{3}+\\frac{1}{27}-\\left(x^{3}-\\frac{1}{27}\\right)=\\frac{2}{27}$.") },
      { at: "605.r5c3.12", swap: [[F`$x\left( x+\frac{2}{3}\right)$`, F`$\left( x-\frac{1}{3}\right) \left( x+\frac{4}{3}\right)$`]], why: wrong("$\\left(x-\\frac{1}{3}\\right)\\left(x+\\frac{1}{3}\\right)+\\left(x-\\frac{1}{3}\\right)=\\left(x-\\frac{1}{3}\\right)\\left(x+\\frac{4}{3}\\right)$.", "$\\left(x-\\frac{1}{3}\\right)\\left(x+\\frac{1}{3}\\right)+\\left(x-\\frac{1}{3}\\right)=\\left(x-\\frac{1}{3}\\right)\\left(x+\\frac{4}{3}\\right)$.") },
      { at: "1355.r4c2.5", swap: [["-2x^{3}-3x^{2}+4x+2", "2-2x^{2}"]], why: wrong("$\\frac{3}{x+2}-\\frac{2x-1}{x}=\\frac{3x-(2x-1)(x+2)}{x(x+2)}=\\frac{2-2x^{2}}{x(x+2)}$.", "$\\frac{3}{x+2}-\\frac{2x-1}{x}=\\frac{3x-(2x-1)(x+2)}{x(x+2)}=\\frac{2-2x^{2}}{x(x+2)}$.") },
      {
        at: "1355.r5c2.1", swap: [[F`\frac{\left( x-1\right) \left( 2x-1\right) }{x^{3}-1}`, F`\frac{x\left( 2x-1\right) }{x^{2}+x+1}`], [F`\frac{2x-1}{2x+1}`, F`\frac{1}{2x+1}`]],
        why: wrong("b) thiếu thừa số x; e) $\\frac{(2x-1)(2x+1)}{(2x-1)(4x^{2}+2x+1)}\\cdot \\frac{4x^{2}+2x+1}{(2x+1)^{2}}=\\frac{1}{2x+1}$.", "b) a factor x is missing; e) $\\frac{(2x-1)(2x+1)}{(2x-1)(4x^{2}+2x+1)}\\cdot \\frac{4x^{2}+2x+1}{(2x+1)^{2}}=\\frac{1}{2x+1}$."),
      },
      { at: "1617.r2c3.3", swap: [[F`\frac{16}{17}`, F`\frac{18}{17}`]], why: wrong("Quy đồng được $17x=18$.", "Clearing denominators gives $17x=18$.") },
      { at: "1617.r2c3.7", swap: [["Ex 5.", "Ex 7."]], why: wrong("Đáp án này là của Exercise 7: $(108+4\\cdot 15):4=42$.", "This answers Exercise 7: $(108+4\\cdot 15):4=42$.") },
      { at: "1617.r3c3.6", swap: [["The numbers are $43,44,45.$", F`$100$ g of $30\%$ acid solution and $300$ g of $10\%$ acid solution.`]], why: wrong("Đáp án của Exercise 6 bị ghi xuống dòng dưới với số 5; dòng này là của Bài 25.", "The answer to Exercise 6 stands one line lower under the number 5; this line belongs to Lesson 25.") },
      { at: "1617.r3c3.7", swap: [[F`Ex 5. $100$ g of $30\%$ acid solution and $300$ g of $10\%$ acid solution.`, ""]], why: wrong("Đã chuyển lên Exercise 6.", "Moved up to Exercise 6.") },
      { at: "2004.r2c2.6", swap: [["173,2$ cm$^{\\text{2}}$", "173.2$ cm$^{\\text{3}}$"]], why: wrong("Đây là thể tích nên đơn vị là cm³; dấu thập phân viết theo tiếng Anh.", "This is a volume, so the unit is cm³; the decimal point follows English style.") },
      { at: "2004.r3c2.7", swap: [["Ex 4. 14 m$^{\\text{2}}$.", F`Ex 4. a) $\frac{8}{3}\approx 2.67$ m$^{\text{3}}$. b) 14 m$^{\text{2}}$.`]], why: wrong("Thiếu đáp án câu a: $V=\\frac{1}{3}\\cdot 2^{2}\\cdot 2=\\frac{8}{3}$ m³.", "Part a) was missing: $V=\\frac{1}{3}\\cdot 2^{2}\\cdot 2=\\frac{8}{3}$ m³.") },
    ],
    place: [
      { from: "2245", chapter: 5, lesson: 18, why: wrong("Dữ liệu rời rạc và liên tục được dạy ở Bài 18.", "Discrete and continuous data are taught in Lesson 18.") },
      { from: "2263", chapter: 9, lesson: 34, why: wrong("Trường hợp đồng dạng góc – góc được dạy ở Bài 34.", "Angle–angle similarity is taught in Lesson 34.") },
      { from: "2478", chapter: 5, lesson: null, why: wrong("Dự án về thu thập và biểu diễn dữ liệu, thuộc Chương 5.", "The project is about collecting and presenting data, which is Chapter 5.") },
    ],
    settle: [
      { code: "title_mismatch", why: BY_NAME },
      { code: "answer_clash", why: wrong("Đã sửa đáp án Exercise 3d, Bài 25.", "The answer to Exercise 3d, Lesson 25, was corrected.") },
      { code: "key_missing", at: "1617.r2c1.1", why: wrong("Exercise 7 đã có đáp án sau khi sửa số bài.", "Exercise 7 has its answer once the number is corrected.") },
      { code: "key_missing", at: "1617.r4c1.1", why: wrong("Đáp án Exercise 3 là hình vẽ đồ thị, xem ở mục Đáp án.", "The answer to Exercise 3 is a drawing; see the answer key.") },
    ],
    ask: [["Bài 39, Exercise 4: lều đáy 2 m, cao 2 m thì trung đoạn phải là $\\sqrt{5}\\approx 2.24$ m, không phải 2.5 m như đề. Đáp án hiện tính theo số liệu của đề.", "Lesson 39, Exercise 4: a tent with base 2 m and height 2 m has slant height $\\sqrt{5}\\approx 2.24$ m, not the 2.5 m given. The answers use the numbers as given."]],
  },
  {
    sha256: "3dd297faeab499c57f8bab8d21e12e9a9dec056ed0cbd851fca806cd3c278869",
    pdf: { sha256: "82d3739f158aa82a09dbba5b95bfcba7beb751ad26172b5b2e63af8fb897e3f4", shift: 0 },
    fixes: [
      broken("104.r8c3.1", "x+y=2", "x+3y=2"), broken("123", "2x-y=4", "x+2y=-3"), broken("135", "2x+5y=-1", "3x-y=7"),
      { at: "148.r4c3.1", swap: [[F`$\{x+y=2\ x+3y=2\ .$`, `${sys("x+y=2", "x+3y=2")}.`]] },
      broken("162", "x-y=2", "2x+3y=9"), broken("169", "4x+5y=23", "12x-y=21"), broken("172", "12x+15y=69", "12x-y=21"),
      broken("178", "x-y=2", "2x-3y=5"), broken("179", "x+2y=13", "3x-2y=-1"), broken("180", "0.4x-0.8y=1.6", "-x+2y=-4"),
      broken("182", "2x+3y=13", "2x-y=2", "\\ \\ "), broken("183", "3x+2y=14", "5x-3y=17"), broken("184", "0.5x+1.5y=5.5", "2.5x-0.5y=3.5"),
      broken("196.r4c3.2", "x+y=25", "x-y=1"), broken("217", F`u+v=\frac{1}{16}`, F`15u+6v=\frac{3}{4}`),
      { at: "166", swap: [["$x=1$", "$x=3$"]], why: wrong("Dòng trên vừa tìm được $x=3$, và $y=3-2=1$.", "The line above found $x=3$, and $y=3-2=1$.") },
      { at: "231.r3c3.9", swap: [[F`Cost of a bagel: $\$3$. Cost of a bagel: $\$3$.`, F`Cost of a bagel: $\$3$. Cost of a can of orange juice: $\$2$.`]], why: wrong("Nghiệm là $(3,2)$: bánh \\$3, nước cam \\$2.", "The solution is $(3,2)$: bagel \\$3, juice \\$2.") },
      { at: "231.r4c3.2", swap: [["$10$ cm", "$10$ m"]], why: wrong("Đề tính bằng mét.", "The question uses metres.") },
      { at: "388.r2c3.1", swap: [[F`$x=\frac{1}{2},$`, F`$x=-\frac{1}{2},$`]], why: wrong("$2x+1=0$ cho $x=-\\frac{1}{2}$.", "$2x+1=0$ gives $x=-\\frac{1}{2}$.") },
      { at: "388.r2c3.6", swap: [[F`$x=-\frac{5}{2},$`, F`$x=\frac{6\pm \sqrt{86}}{2},$`]], why: wrong("Quy đồng được $2x^{2}-12x-25=0$; $-\\frac{5}{2}$ không thỏa mãn. Nếu muốn nghiệm gọn hơn, thầy cô có thể đổi đề.", "Clearing denominators gives $2x^{2}-12x-25=0$; $-\\frac{5}{2}$ does not satisfy it. Change the question if you want a neater solution.") },
      { at: "388.r2c3.7", swap: [[F`$x=-1$ or $x=-\frac{1}{2}$,`, "no real solution,"]], why: wrong("Quy đồng được $2x^{2}+3x+7=0$, có $\\Delta =9-56<0$. Nếu muốn có nghiệm $-1$ và $-\\frac{1}{2}$, vế phải phải có tử là 11.", "Clearing denominators gives $2x^{2}+3x+7=0$, with $\\Delta =9-56<0$. For the solutions $-1$ and $-\\frac{1}{2}$ the right-hand numerator would have to be 11.") },
      { at: "388.r3c3.6", swap: [[F`-4x-5\ge -4y-5`, F`-4x-5\le -4y-5`]], why: wrong("Cộng cùng một số không đổi chiều bất đẳng thức.", "Adding the same number keeps the direction of the inequality.") },
      { at: "1528.r2c2.3", swap: [["cm$^{\\text{2}}$", "m$^{\\text{2}}$"]], why: wrong("Đề tính bằng mét.", "The question uses metres.") },
      { at: "862.r3c2.1", swap: [["ax^2+bx+c=0", "$ax^{2}+bx+c=0$"], [F`a\ne0`, F`$a\ne 0$`]] },
      { at: "625", swap: [[F`\$ACB\$ is 180o`, F`$ACB$ is $180^{\circ}$`]] },
      { at: "1415", swap: [["BACand CAD", F`$\widehat{BAC}$ and $\widehat{CAD}$`]] },
      { at: "1416", swap: [["12oBACCAD==", F`$\widehat{BAC}=\widehat{CAD}=12^{\circ}$`]] },
      { at: "1427", swap: [["2Cos3612sin18oo=−", F`$\cos 36^{\circ}=1-2\sin^{2}18^{\circ}$`]] },
      { at: "2067", swap: [["centre O and outer radius 30\u00a0mR=", "centre $O$ and outer radius $R=30$ m"], ["perimeter arc AB, occupying exactly 15 of", F`perimeter arc $AB$, occupying exactly $\frac{1}{5}$ of`], ["camera C", "camera $C$"], ["major arc AB", "major arc $AB$"]] },
      { at: "2069", swap: [["AOB∠", F`$\angle AOB$`], ["arc AB", "arc $AB$"]] },
      { at: "2070", swap: [["point C on the major arc AB", "point $C$ on the major arc $AB$"], ["ACB∠", F`$\angle ACB$`], ["markers A and B", "markers $A$ and $B$"]] },
      { at: "2071", swap: [["point D along the same major arc AB", "point $D$ along the same major arc $AB$"], ["ACBADB∠=∠", F`$\angle ACB=\angle ADB$`]] },
      { at: "2072", swap: [["point E", "point $E$"], ["segment AE", "segment $AE$"], ["centre O", "centre $O$"], ["ABE∠", F`$\angle ABE$`]] },
      { at: "2074", swap: [["PQR△", F`$\triangle PQR$`], ["18\u00a0mPQ=, 24\u00a0mQR=, and 30\u00a0mPR=", "$PQ=18$ m, $QR=24$ m, and $PR=30$ m"]] },
      ...["2076", "2082", "2113"].map((at) => ({ at, swap: [["PQR△", F`$\triangle PQR$`]] as [string, string][] })),
      { at: "2078", swap: [["(,,PQ and R)", "($P$, $Q$ and $R$)"], ["PQR△", F`$\triangle PQR$`]] },
      { at: "2083", swap: [["sprayR", F`$R_{\text{spray}}$`]] },
      { at: "2086", swap: [["Arears=⋅", F`$\text{Area}=r\cdot s$`], ["(where s is", "(where $s$ is"], ["flowerr", F`$r_{\text{flower}}$`]] },
      { at: "2103", swap: [["360∘", F`$360^{\circ}$`]] },
      { at: "2115", swap: [["Arears=", F`$r=\frac{\text{Area}}{s}$`]] },
      { at: "2119.r2c2.1", swap: [["sprayflowerR,r", F`$R_{\text{spray}}$, $r_{\text{flower}}$`]] },
    ],
    place: [],
    settle: [
      { code: "system_line", why: wrong("Hệ phương trình đã viết lại theo PDF.", "The systems were rewritten from the PDF.") },
      { code: "ole_equation", why: wrong("Công thức đã gõ lại theo PDF.", "The formulas were typed again from the PDF.") },
      { code: "raw_latex", at: "862.r3c2.1", why: PDF_SAME },
      { code: "answer_clash", why: wrong("Đã sửa đáp án Exercise 1a, 2b, 2c, Bài 4.", "The answers to Exercises 1a, 2b and 2c, Lesson 4, were corrected.") },
      { code: "unclassified", at: "1532", why: LIST },
    ],
    ask: [["Kế hoạch phân đoạn “Linear Inequality In Two Variables” (Chương 2) nói về bất phương trình hai ẩn, trong khi Bài 6 là một ẩn. Thầy cô chọn gắn vào Bài 6 hay bỏ.", "The segment plan “Linear Inequality In Two Variables” (Chapter 2) is about two unknowns, while Lesson 6 has one. Decide whether to place it in Lesson 6 or leave it out."]],
  },
];

export const correctionsFor = (sha256: string | undefined) => ALL.find((c) => c.sha256 === sha256);
/** The Word file this PDF is another copy of, so that it is attached instead of being read again by AI. */
export const wordOfPdf = (sha256: string) => ALL.find((c) => c.pdf.sha256 === sha256)?.sha256;
/** A piece cut out of a formula, made whole so that it can be displayed by itself. */
export const pieceText = (s: string) => (s.split("$").length % 2 === 0 ? `$${s}` : !s.includes("$") && /\\|[\^_]\{/.test(s) ? `$${s}$` : s);
/** Undefined when the paragraph is not the one the correction was written for. */
export function applySwap(text: string, swap: Correction["swap"]): string | undefined {
  let out = text;
  for (const [from, to] of swap) {
    if (out.split(from).length !== 2) return undefined;
    out = out.replace(from, () => to);
  }
  return out;
}

export type OpenFlag = { id: string; section_id: string | null; code: string; at: string };
type Spot = { id: string; at_from: string; chapter_no: number | null; lesson_no: number | null; published: boolean; fixes: Fixes };
/** What is still to do. A place a teacher has corrected, or a published section, is left alone. */
export function pending(c: Corrections, sections: Spot[], flags: OpenFlag[]) {
  const free = new Map(sections.filter((s) => !s.published).map((s) => [s.id, s]));
  const done = new Set(sections.flatMap((s) => Object.keys(s.fixes)));
  return {
    fixes: c.fixes.filter((f) => !done.has(f.at)),
    place: c.place.flatMap((p) => [...free.values()].filter((s) => s.at_from === p.from && (s.chapter_no !== p.chapter || s.lesson_no !== p.lesson)).map((s) => ({ ...p, id: s.id }))),
    flags: flags.filter((f) => f.section_id && free.has(f.section_id) && c.settle.some((x) => x.code === f.code && (x.at === undefined || x.at === f.at))),
  };
}
const steps = (at: string) => (at.match(/\d+/g) ?? []).map(Number);
const before = (a: number[], b: number[]) => {
  const i = a.findIndex((n, k) => n !== b[k]);
  return i < 0 || (b[i] !== undefined && a[i] < b[i]);
};
/** The section a paragraph belongs to: the last one that starts at or before it. Two sections can share one table. */
export const homeOf = <S extends { at_from: string }>(sections: S[], at: string) =>
  sections.reduce<S | undefined>((best, s) => (before(steps(s.at_from), steps(at)) && (!best || before(steps(best.at_from), steps(s.at_from))) ? s : best), undefined);
/** The corrected paragraphs of one section, in order. */
export const corrected = (fixes: Correction[], blocks: Block[]) => {
  const at = new Map(paras(blocks).map((p) => [p.at, p]));
  return fixes.flatMap((f) => {
    const p = at.get(f.at);
    const text = p && applySwap(paraText(p), f.swap);
    return text === undefined ? [] : [{ at: f.at, text }];
  });
};
