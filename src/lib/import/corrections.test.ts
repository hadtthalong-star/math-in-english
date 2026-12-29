import { existsSync, readFileSync } from "node:fs";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { generate, type SourceSection } from "../lesson/generate";
import { answersFor } from "../lesson/packs/answers";
import { classify } from "./classify";
import { applySwap, corrected, correctionsFor, homeOf, pending, pieceText, wordOfPdf } from "./corrections";
import { readDocx } from "./docx";

const SHA: Record<number, string> = {
  6: "afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a", 7: "d3cdd8cb437068f00fad4f4224ab37833fcc793ce7a916b7f2bcea3f6a0dcac6",
  8: "756444b0976f48899e06ac026f45934fa634a2c6adce77f4c803bdb0aed9c933", 9: "3dd297faeab499c57f8bab8d21e12e9a9dec056ed0cbd851fca806cd3c278869",
};
const maths = (s: string) => [...s.replaceAll("\\$", "").matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
const shows = (s: string) => {
  expect(s.replaceAll("\\$", "").split("$").length % 2, s).toBe(1);
  for (const tex of maths(s)) expect(() => katex.renderToString(tex), s).not.toThrow();
};

describe("prepared corrections", () => {
  it("replace only a piece that occurs once", () => {
    expect(applySwap("a b", [["b", "$1"]])).toBe("a $1");
    expect(applySwap("b b", [["b", "c"]])).toBeUndefined();
    expect(applySwap("a", [["b", "c"]])).toBeUndefined();
  });
  it("leave a teacher's corrections and published sections alone", () => {
    const c = correctionsFor(SHA[7])!;
    const s = { id: "s", at_from: "1813", chapter_no: 3, lesson_no: null, published: false, fixes: {} };
    const flag = { id: "f", section_id: "s", code: "unclassified", at: "1861" };
    const all = pending(c, [s], [flag]);
    expect([all.fixes.length, all.place.length, all.flags.length]).toEqual([c.fixes.length, 1, 1]);
    const after = pending(c, [{ ...s, published: true, fixes: { [c.fixes[0].at]: "mine" } }], [flag]);
    expect([after.fixes.length, after.place.length, after.flags.length]).toEqual([c.fixes.length - 1, 0, 0]);
  });
  it("know the PDF copy of each file", () => {
    for (const sha of Object.values(SHA)) expect(wordOfPdf(correctionsFor(sha)!.pdf.sha256)).toBe(sha);
    expect(wordOfPdf("other")).toBeUndefined();
  });
});

for (const grade of [6, 7, 8, 9]) {
  const file = `tests/samples/${grade}.docx`;
  describe.skipIf(!existsSync(file))(`grade ${grade} beside the original`, () => {
    const out = existsSync(file) ? classify(readDocx(readFileSync(file)), `${grade}.docx`) : null!;
    const c = correctionsFor(SHA[grade])!;
    const sections = out ? out.sections.map((s, i) => ({ ...s, id: String(i) })) : [];
    it("every correction fits its paragraph and displays", () => {
      const texts = sections.flatMap((s) => corrected(c.fixes, s.blocks));
      expect(texts.map((x) => x.at).sort()).toEqual(c.fixes.map((f) => f.at).sort());
      texts.forEach((x) => shows(x.text));
      c.fixes.flatMap((f) => f.swap.flat()).forEach((x) => shows(pieceText(x)));
    });
    it("finds the section of every correction", () => {
      for (const f of c.fixes) expect(corrected([f], homeOf(sections, f.at)!.blocks), f.at).toHaveLength(1);
    });
    it("closes every note except what is left to a teacher", () => {
      const placed = new Set(c.place.map((p) => p.from));
      const open = sections.flatMap((s) => s.flags.filter((f) => !placed.has(s.at_from) && !c.settle.some((x) => x.code === f.code && (x.at === undefined || x.at === f.at))));
      expect(open.length).toBeLessThanOrEqual(c.ask.length);
    });
    it("every exercise without an answer has a draft, and no draft is left over", () => {
      const links = sections.flatMap((s) => (s.link ? [{ worksheet_id: s.id, key_id: sections[out.sections.indexOf(s.link.key)].id, key_at: s.link.at }] : []));
      const keys = sections.filter((s) => s.kind === "answer_key");
      const fixesOf = (s: (typeof sections)[number]) => Object.fromEntries(corrected(c.fixes, s.blocks).map((x) => [x.at, x.text]));
      const src = (list: typeof sections) => list.map((s) => ({ ...s, source_id: "x", fixes: fixesOf(s) })) as unknown as SourceSection[];
      for (const no of new Set(sections.flatMap((s) => s.lesson_no ?? []))) {
        const own = sections.filter((s) => s.lesson_no === no && s.kind !== "answer_key");
        const near = keys.filter((k) => k.chapter_no === own[0].chapter_no || links.some((l) => l.key_id === k.id && own.some((s) => s.id === l.worksheet_id)));
        const bare = generate({ no, title: own[0].lesson_title }, src(own), src(near), links).filter((i) => i.step === "practice" && !i.answer).map((i) => i.source_key);
        const drafts = answersFor(SHA[grade], no);
        expect(Object.keys(drafts).sort(), `lesson ${no}`).toEqual(bare.sort());
        Object.values(drafts).forEach(shows);
      }
    });
  });
}
