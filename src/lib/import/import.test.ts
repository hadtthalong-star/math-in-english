import { existsSync, readFileSync } from "node:fs";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { makeDocx } from "../../../tests/make-docx";
import { classify, itemsOf } from "./classify";
import { readDocx } from "./docx";
import { ocrToDoc, parseOcr } from "./ocr";
import { blank, blockText, paras, paraText } from "./text";
import { normalized, report, type Imported } from "./export";
import type { Outcome } from "./classify";
import type { Doc } from "./types";

const kinds = (o: Outcome) => o.sections.map((s) => s.kind);
const badMath = (d: Doc) =>
  paras(d.blocks).flatMap((p) => p.runs).filter((r) => {
    if (r.t !== "m") return false;
    try { katex.renderToString(r.tex, { throwOnError: true, strict: false }); return false; } catch { return true; }
  });

describe("Word import", () => {
  const doc = readDocx(makeDocx());
  const out = classify(doc, "sample.docx");
  const section = (kind: string) => out.sections.find((s) => s.kind === kind)!;

  it("sorts every part of a lesson, the key, the plan and the project", () => {
    expect(out.grade).toBe(6);
    expect(kinds(out)).toEqual(expect.arrayContaining(["objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet", "answer_key", "lesson_plan", "mini_project"]));
    expect(section("worksheet")).toMatchObject({ chapter_no: 1, chapter_title: "FRACTIONS", lesson_no: 1, lesson_title: "Comparing fractions" });
    expect(section("mini_project")).toMatchObject({ chapter_no: 1, title: "A FAIR PIZZA" });
    expect(kinds(out)).not.toContain("other");
  });
  it("keeps formulas, pictures and positions", () => {
    expect(section("vocabulary").items[0]).toMatchObject({ en: "numerator", vi: "tử số", ex: "The numerator of $\\frac{3}{5}$ is 3." });
    const math = paras(section("vocabulary").blocks).flatMap((p) => p.runs).find((r) => r.t === "m");
    expect(math).toMatchObject({ src: expect.stringContaining("<m:f>") });
    expect(paras(section("worked_examples").blocks).flatMap((p) => p.runs)).toContainEqual(expect.objectContaining({ t: "i", w: 100, alt: "A square" }));
    expect([...doc.media.values()][0].mime).toBe("image/png");
    expect(paras(section("vocabulary").blocks).every((p) => /^\d+\.r\d+c\d+\.\d+$/.test(p.at))).toBe(true);
  });
  it("flags what a reviewer has to check", () => {
    expect(section("vocabulary").flags).toContainEqual(expect.objectContaining({ code: "missing_example", detail: "denominator" }));
    expect(section("answer_key").flags).toContainEqual(expect.objectContaining({ code: "key_missing", detail: "1. Comparing fractions: Ex 2" }));
  });
  it("joins the worksheet to its row of the key and writes one file per lesson", () => {
    const link = section("worksheet").link!;
    expect(link.key).toBe(section("answer_key"));
    const id = (s: (typeof out.sections)[number]) => String(out.sections.indexOf(s));
    const src: Imported = {
      file: "sample <1>.docx", sha256: "a".repeat(64), grade: 6, links: [{ worksheet_id: id(section("worksheet")), key_id: id(link.key), key_at: link.at }],
      sections: out.sections.map((s) => ({ ...s, id: id(s), grade: 6, fixes: {}, status: "pending", published: false })),
      flags: [...out.flags.map((f) => ({ ...f, section_id: null })), ...out.sections.flatMap((s) => s.flags.map((f) => ({ ...f, section_id: id(s) })))],
    };
    const files = normalized(src);
    expect([...files.keys()]).toEqual(["ch01-l01.json", "ch01.json", "index.md"]);
    const lesson = JSON.parse(files.get("ch01-l01.json")!);
    expect(lesson.exercises).toMatchObject([{ no: 1, answer: "The first.", key: { label: "Comparing fractions" } }, { no: 2, answer: null }]);
    expect(lesson.sections.find((s: { kind: string }) => s.kind === "vocabulary").items[0].ex).toContain("$\\frac{3}{5}$");
    const html = report(src, (s) => s, () => null, "1/1/2027");
    expect(html).toContain("sample &lt;1&gt;.docx");
    expect(html).toContain("<td>Ex 2</td>");
    expect(html).toContain("Từ vựng thiếu câu ví dụ");
  });
  it("applies a correction without touching the original", () => {
    const v = section("vocabulary");
    const p = paras(v.blocks).find((x) => paraText(x) === "numerator")!;
    expect(itemsOf("vocabulary", v.blocks, { [p.at]: "numerator (n)" })[0].en).toBe("numerator (n)");
    expect(paraText(p)).toBe("numerator");
  });
  it("reads a merged cell from every row it covers", () => {
    const c = (s: string, o = {}) => ({ blocks: [{ k: "p" as const, at: s, runs: [{ t: "x" as const, s }] }], ...o });
    const table = { k: "t" as const, at: "1", rows: [[c("English"), c("Vietnamese"), c("Example sentence")], [c("line"), c("đường thẳng"), c("One sentence for both.", { rs: 2 })], [c("ray"), c("tia")]] };
    expect(itemsOf("vocabulary", [table]).map((x) => x.ex)).toEqual(["One sentence for both.", "One sentence for both."]);
  });
  it("refuses files that are not Word documents", () => {
    expect(() => readDocx(new Uint8Array([1, 2, 3]))).toThrow("BAD_FILE");
  });
});

// The school's own documents are not part of the project; put them in tests/samples to run this.
describe.each([[6, 43], [7, 37], [8, 39], [9, 32]])("sample document, grade %i", (grade, lessons) => {
  const file = `tests/samples/${grade}.docx`;
  it.skipIf(!existsSync(file))("loses nothing and finds every lesson", () => {
    const doc = readDocx(new Uint8Array(readFileSync(file)));
    const out = classify(doc, `GRADE ${grade}.docx`);
    expect(out.grade).toBe(grade);
    expect(badMath(doc)).toEqual([]);
    for (const kind of ["vocabulary", "expressions", "worked_examples", "worksheet"]) expect(kinds(out).filter((k) => k === kind)).toHaveLength(lessons);
    const kept = new Set([...out.sections.flatMap((s) => s.blocks), ...out.heads, ...out.dropped]);
    expect(doc.blocks.filter((b) => !kept.has(b) && !blank(b)).map((b) => blockText(b))).toEqual([]);
  });
});

describe("scanned pages", () => {
  const block = (page: number, type: string, text: string, o = {}) => ({ page, type, text, rows: [], uncertain: false, ...o });
  const json = JSON.stringify({ blocks: [
    block(1, "part_heading", "PART 1: VOCABULARY AND WORKSHEETS"), block(1, "heading", "CHAPTER 2: ANGLES"), block(1, "heading", "Lesson 5. Types of angles"),
    block(1, "paragraph", "1. Key vocabulary"), block(1, "table", "", { rows: [["English", "Vietnamese", "Example sentence"], ["angle", "góc", "$\\widehat{ABC}$ is an angle."]] }),
    block(2, "paragraph", "4. Worksheet"), block(2, "paragraph", "Exercise 1. Name the angle.", { uncertain: true }), block(2, "figure", "Angle ABC"),
  ] });
  it("go through the same classifier, with page positions and flags", () => {
    const doc = ocrToDoc([{ page_from: 5, result: parseOcr(json, 4) }]);
    const out = classify(doc);
    const v = out.sections.find((s) => s.kind === "vocabulary")!;
    expect(v).toMatchObject({ lesson_no: 5, page: 5, at_from: "p5.4" });
    expect(v.items[0]).toMatchObject({ en: "angle", ex: "$\\widehat{ABC}$ is an angle." });
    const w = out.sections.find((s) => s.kind === "worksheet")!;
    expect(w.page).toBe(6);
    expect(w.flags.map((f) => [f.code, f.at])).toEqual(expect.arrayContaining([["ocr_uncertain", "p6.2"], ["figure", "p6.3"]]));
  });
  it("rejects a cut-off or impossible answer", () => {
    expect(() => parseOcr(json.slice(0, 80), 4)).toThrow("OCR_FAILED");
    expect(() => parseOcr(json, 1)).toThrow("OCR_FAILED");
  });
});
