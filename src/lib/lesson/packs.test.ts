import { existsSync, readFileSync } from "node:fs";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { classify } from "../import/classify";
import { readDocx } from "../import/docx";
import { blank, paras, paraText } from "../import/text";
import { generate, type SourceSection } from "./generate";
import { packFor } from "./packs";
import { formulasIn } from "./speech";

const pack = packFor("afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a", 27)!;
const maths = (s: string) => [...s.replaceAll("\\$", "").matchAll(/\$([^$]+)\$/g)].map((m) => m[1].replace(/\s/g, ""));
const texts = (x: unknown): string[] => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(texts) : []);

describe("additions for Lesson 27, Grade 6", () => {
  it("belong to one file and lesson", () => {
    expect(packFor("other", 27)).toBeUndefined();
    expect(packFor(pack.sha256, 26)).toBeUndefined();
  });
  it("have one right answer each and formulas that display", () => {
    expect(new Set(pack.items.map((i) => i.key)).size).toBe(pack.items.length);
    for (const i of pack.items) {
      if (i.type !== "mcq") continue;
      expect(new Set(i.options).size).toBe(i.options!.length);
      expect(i.notes).toHaveLength(i.options!.length);
      expect(i.notes!.flatMap((n, k) => (n ? [] : [String(k)]))).toEqual([i.answer]);
    }
    for (const tex of texts(pack).flatMap(maths)) expect(() => katex.renderToString(tex), tex).not.toThrow();
  });
});

const file = "tests/samples/6.docx";
describe.skipIf(!existsSync(file))("the pack beside the original", () => {
  const all = existsSync(file) ? classify(readDocx(readFileSync(file)), "6.docx").sections : [];
  const own = all.filter((s) => s.lesson_no === 27);
  it("translates every line and keeps every formula", () => {
    for (const s of own.filter((x) => x.kind !== "vocabulary")) {
      const lines = pack.lines[s.kind] ?? {};
      const source = paras(s.blocks).filter((p) => !blank(p));
      expect(Object.keys(lines).sort()).toEqual(source.map((p) => p.at).sort());
      for (const p of source) expect(maths(lines[p.at]), p.at).toEqual(maths(paraText(p, {})));
    }
  });
  it("explains exactly the questions built from the worksheet, reaching the original answer", () => {
    const as = (s: (typeof all)[number], i: number) => ({ ...s, id: `${i}`, fixes: {} }) as unknown as SourceSection;
    const keys = all.filter((s) => s.kind === "answer_key" && s.chapter_no === 6).map((s, i) => as(s, 100 + i));
    const items = generate({ no: 27, title: own[0].lesson_title! }, own.map(as), keys).filter((i) => i.step === "practice");
    expect(items.map((i) => i.source_key).sort()).toEqual(Object.keys(pack.fill).sort());
    for (const i of items) {
      const f = pack.fill[i.source_key];
      expect(["numeric", "text"]).toContain(i.type);
      for (const text of [f.explanation_en, f.explanation_vi]) expect(text.replaceAll("\\,", ""), i.source_key).toContain(i.answer);
      if (i.type === "numeric") expect(maths(f.hint_en).concat(f.hint_en.split(" ")), i.source_key).not.toContain(i.answer);
    }
  });
});

it("reads the formulas of a lesson once each", () => {
  expect(formulasIn(["$40\\div \\frac{4}{5}$ and \\$40", "$40\\div \\frac{4}{5}$, $x$"])).toEqual([{ tex: "40\\div \\frac{4}{5}", read: "40 divided by 4 over 5" }]);
});
