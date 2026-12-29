import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { makeT } from "./lang";
import { lastDays, period, slotText, usageSheets, type Usage } from "./usage";
import { workbook } from "./xlsx";

const at = Date.parse("2026-12-28T18:30:00Z"); // already 29 December in Vietnam

describe("period", () => {
  it("defaults to thirty days ending today in Vietnam", () => {
    expect(period(undefined, undefined, at)).toEqual({ from: "2026-11-30", to: "2026-12-29" });
    expect(lastDays(1, "2026-12-29")).toEqual({ from: "2026-12-29", to: "2026-12-29" });
  });
  it("takes real dates in order only", () => {
    expect(period("2026-09-01", "2026-09-30", at)).toEqual({ from: "2026-09-01", to: "2026-09-30" });
    for (const [a, b] of [["2026-09-30", "2026-09-01"], ["2026-02-30", "2026-03-01"], ["2020-01-01", "2026-01-01"], ["x", "2026-01-01"], [["2026-01-01"], "2026-01-02"]]) expect(period(a, b, at).to).toBe("2026-12-29");
  });
  it("labels days, weeks and months", () => {
    const t = makeT("vi");
    expect([slotText("2026-09-07", "day", t), slotText("2026-09-07", "week", t), slotText("2026-09-01", "month", t)]).toEqual(["07/09", "Tuần từ 07/09", "09/2026"]);
  });
});

describe("Excel file", () => {
  const files = (sheets: Parameters<typeof workbook>[0]) => Object.fromEntries(Object.entries(unzipSync(workbook(sheets))).map(([k, v]) => [k, strFromU8(v)]));
  it("keeps numbers, dates and text apart, and never runs text as a formula", () => {
    const x = files([{ name: "A/B", columns: [{ title: "Name" }, { title: "Mark" }, { title: "At" }], rows: [["=1+1 <b>\u0001", 8.5, new Date("2026-12-28T17:00:00Z")], [null, NaN, null]] }]);
    const sheet = x["xl/worksheets/sheet1.xml"];
    expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;b&gt;</t></is></c><c r="B2"><v>8.5</v></c><c r="C2" s="2"><v>46385</v></c>');
    expect(sheet).toContain('<row r="3"></row>');
    expect(sheet).not.toContain("<f>");
    expect(x["xl/workbook.xml"]).toContain('name="A B"');
  });
  it("gives every sheet as many cells as columns", () => {
    const u: Usage = {
      unit: "day", totals: { active_students: 1, active_teachers: 1, steps: 1, answers: 1, tests: 1, handed_in: 1, taught: 1, tasks: 1 }, timeline: [{ from: "2026-12-28", students: 1, actions: 2 }],
      classes: [{ id: "c", name: "6A", grade: 6, school_year: "2026-2027", teacher: "T", students: 2, active: 1, steps: 1, answers: 1, tests: 1, handed_in: 0, test_avg: null, last_at: null }],
      teachers: [{ id: "t", name: "T", active: true, classes: 1, students: 2, tasks: 0, tests: 0, projects: 0, questions: 0, sheets: 0, plans: 0, taught: 0, marked: 0, reviewed: 0, last_at: null }],
      materials: [{ grade: 6, files: 1, sections: 1, approved: 1, published: 1, errors: 0, lessons: 1, studied: 1 }],
      lessons: [{ id: "l", title_en: "L", title_vi: "B", grade: 6, students: 1, actions: 2 }],
      tests: [{ id: "x", title_en: "L", title_vi: "B", kind: "exit", grade: 6, class_name: null, attempts: 1, students: 1, waiting: 0, average: 7.5 }],
      students: [{ id: "s", name: "S", grade: 6, active: true, classes: "6A", days: 1, steps: 1, answers: 1, lesson_tests: 0, tests: 1, test_avg: 7.5, worksheets: 0, projects: 0, last_at: "2026-12-28T17:00:00Z" }],
    };
    const sheets = usageSheets(u, { from: "2026-12-01", to: "2026-12-28" }, makeT("vi"));
    for (const s of sheets) for (const r of s.rows) expect(r, s.name).toHaveLength(s.columns.length);
    expect(new Set(sheets.map((s) => s.name)).size).toBe(8);
    expect(Object.keys(files(sheets)).filter((k) => k.startsWith("xl/worksheets/"))).toHaveLength(8);
  });
});
