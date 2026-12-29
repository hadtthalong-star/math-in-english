import { describe, expect, it } from "vitest";
import { readDocx } from "../import/docx";
import { ommlToTex } from "../import/omml";
import { blockText } from "../import/text";
import { parseXml } from "../import/xml";
import { sheetDocx, type Paper } from "./docx";
import { box, shapesSvg } from "./figure";
import { texToOmml } from "./omml";
import { issues, keepOrigin } from "./question";
import { fromWorksheet, pickQuestions } from "./sheet";
import type { SheetQuestion } from "./slides";
import { levelOf } from "./studio";

const q = (o: Partial<SheetQuestion> = {}): SheetQuestion => ({ type: "numeric", prompt: "Find $x$.", options: [], unit: "", answer: "5", explanation: "", ...o });

describe("origin of questions", () => {
  const old = [q({ key: "a", origin: "source", section: "s", label: "Exercise 1" }), q({ key: "b", origin: "ai" })];
  it("stays, whatever the browser sends", () => {
    const [x, y, z] = keepOrigin(old, [q({ key: "b", origin: "teacher" }), q({ key: "a", prompt: "Changed", origin: "ai" }), q({ origin: "source", section: "s" })]);
    expect(x).toMatchObject({ key: "b", origin: "ai", edited: false });
    expect(y).toMatchObject({ origin: "source", label: "Exercise 1", edited: true });
    expect(z).toMatchObject({ origin: "teacher", section: "" });
  });
  it("cannot be used twice, and remembers fields filled in by AI", () => {
    const [x, y] = keepOrigin(old, [q({ key: "a", ai: ["answer"] }), q({ key: "a" })]);
    expect(x.ai).toEqual(["answer"]);
    expect(y.origin).toBe("teacher");
    expect(y.key).not.toBe("a");
  });
});

describe("points to look at", () => {
  it.each([
    [q(), []], [q({ answer: "" }), ["no_answer"]], [q({ prompt: "Work out $\\frac{1}{2$." }), ["bad_math"]], [q({ explanation: "$2 + 2 = 5$" }), ["wrong_sum"]],
    [q({ prompt: "Solve $2x + 1 = 7$.", unit: "x =", answer: "4" }), ["clash"]], [q({ prompt: "Solve $2x + 1 = 7$.", unit: "x =", answer: "3" }), []],
    [q({ prompt: "Add 2.5 and 1,000.", prompt_vi: "Cộng 2,5 và 1 000." }), []], [q({ prompt: "Add 3 and 4.", prompt_vi: "Cộng 3 và 5." }), ["numbers"]], [q({ picture: true }), ["no_picture"]],
  ])("%#", (x, want) => expect(issues(x)).toEqual(want));
  it("Vietnamese is missed only on a bilingual sheet", () => expect(issues(q(), true)).toEqual(["no_vi"]));
});

describe("equations for Word", () => {
  it.each(["\\frac{1}{2}", "x^{2}+y_{1}", "\\sqrt[3]{8}", "\\widehat{ABC}", "\\left| a\\right|", "\\left( \\frac{a}{b}\\right)", "\\overline{AB}", "a\\le b"])("%s survives the way there and back", (tex) => {
    expect(ommlToTex(parseXml(texToOmml(tex)!).c[0], new Set()).replace(/\s/g, "")).toBe(tex.replace(/\s/g, ""));
  });
  it("a formula that cannot be read is refused", () => expect(texToOmml("\\frac{1}{")).toBeNull());
});

describe("Word file", () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  const paper = (o: Partial<Paper>): Paper => ({
    title: "Fractions", grade: 6, sheet: "Homework", intro: "Read & think", both: true, key: false, draft: false, media: new Map([["sheets/u/a.png", { data: png, ext: "png", w: 100, h: 50 }]]),
    questions: [q({ prompt: "Work out $\\frac{1}{2}+1$.\n[[image:sheets/u/a.png|100|50|]]", prompt_vi: "Tính <nhanh>.", answer: "3/2", explanation: "SECRET", origin: "ai" }), q({ type: "mcq", prompt: "Pick", options: ["one", "two"], options_vi: ["một", ""], answer: "1" })], ...o,
  });
  const read = (p: Paper) => { const d = readDocx(sheetDocx(p)); return { d, text: d.blocks.map((b) => blockText(b)).join("\n") }; };
  it("for students has questions, pictures and equations but no answers", () => {
    const { d, text } = read(paper({}));
    expect(d.flags).toEqual([]);
    expect(d.media.size).toBe(1);
    for (const x of ["Question 1. Work out $\\frac{1}{2}+1$.", "Tính <nhanh>.", "Read & think", "A. one / một", "Name:"]) expect(text).toContain(x);
    expect(text).not.toMatch(/SECRET|3\/2|Written by AI|DRAFT/);
  });
  it("for the teacher has the answers and where questions come from", () => {
    const { text } = read(paper({ key: true, draft: true }));
    for (const x of ["Answer key", "3/2", "SECRET", "B. two", "Written by AI", "DRAFT"]) expect(text).toContain(x);
    expect(text).not.toContain("Work out");
  });
});

describe("figures", () => {
  it("are cut to size and never carry markup", () => {
    const { svg, w, h } = shapesSvg([{ k: "segment", p: [[100, 100], [200, 100]], s: '<img src="x">' }, { k: "circle", p: [[100, 100], [130, 100]] }]);
    expect(svg).not.toContain("<img");
    expect(w).toBeGreaterThan(130);
    expect(h).toBeLessThan(120);
    expect(box([]).w).toBe(480);
  });
  it("put the names of points outside the figure", () => {
    const svg = shapesSvg([{ k: "polygon", p: [[100, 200], [300, 200], [100, 80]] }, { k: "point", p: [[100, 200]], s: "A" }]).svg;
    const [, x, y] = svg.match(/<text x="([\d.]+)" y="([\d.]+)"/)!.map(Number);
    expect(x).toBeLessThan(100);
    expect(y).toBeGreaterThan(200);
    const [, left, top, w, h] = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/)!.map(Number);
    expect(x - 8).toBeGreaterThan(left);
    expect(y + 4).toBeLessThan(top + h);
    expect(w).toBeLessThan(260);
  });
  it("mark a right angle with a square", () => {
    expect(shapesSvg([{ k: "angle", p: [[200, 100], [100, 100], [100, 0]] }]).svg).not.toContain("<path");
    expect(shapesSvg([{ k: "angle", p: [[200, 100], [100, 100], [150, 0]] }]).svg).toContain("<path");
  });
});

it("levels follow the amount to read", () => {
  expect(levelOf("Calculate $2+3$.")).toBe("word");
  expect(levelOf("Write three numbers that are greater than ten and explain your choice.")).toBe("sentence");
  expect(levelOf("An buys two pens. ".repeat(10))).toBe("paragraph");
});

describe("picking from a worksheet", () => {
  const pic = "[[image:s/a.png|10|10|]]";
  const all = [q({ key: "1a", section: "s", label: "Exercise 1a", prompt: `In the diagram, a\n${pic}` }), q({ key: "1b", section: "s", label: "Exercise 1b", prompt: "In the diagram, b" }), q({ key: "2", section: "s", label: "Exercise 2", prompt: "Use the figure." }), q({ key: "3", section: "s", label: "Exercise 3" })];
  const pick = (...k: string[]) => pickQuestions(all, new Set(k)).map((x) => [x.key, x.prompt.includes(pic), Boolean(x.picture)]);
  it("keeps the picture of an exercise with the parts that were picked", () => {
    expect(pick("1b", "3")).toEqual([["1b", true, false], ["3", false, false]]);
    expect(pick("1a", "1b")).toEqual([["1a", true, false], ["1b", false, false]]);
  });
  it("says so when a diagram is spoken of but missing", () => expect(pick("2")).toEqual([["2", false, true]]));
  it("gives a picture above the first exercise to that exercise", () => {
    const p = (at: string, runs: object[]) => ({ k: "p", at, runs });
    const blocks = [p("1", [{ t: "x", s: "Work alone." }]), p("2", [{ t: "i", name: "a.png", w: 10, h: 10 }]), p("3", [{ t: "x", s: "Exercise 1. Name the triangle." }]), p("4", [{ t: "x", s: "Exercise 2. Add 1 and 2." }])];
    const out = fromWorksheet({ no: 1, title: "L" }, { id: "s", kind: "worksheet", blocks, fixes: {}, assets: ["x/a.png"] } as unknown as Parameters<typeof fromWorksheet>[1], [], []);
    expect(out.intro).toBe("Work alone.");
    expect(out.questions.map((x) => x.prompt.includes("[[image:x/a.png"))).toEqual([true, false]);
  });
});
