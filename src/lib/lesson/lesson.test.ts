import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classify } from "../import/classify";
import { readDocx } from "../import/docx";
import { makeDocx } from "../../../tests/make-docx";
import DATA from "./ipa.json";
import { ipaOf, tidy } from "./ipa-core";
import { MATHS_IPA } from "./ipa-maths";
import { generate } from "./generate";
import { keyFor, keyRows, marking, splitExamples, splitKey, splitParts } from "./source";
import { mathToSpeech, textToSpeech } from "./speech";

const ipa = (s: string) => ipaOf(s, (w) => MATHS_IPA[w] ?? (Object.hasOwn(DATA, w) ? tidy((DATA as Record<string, string>)[w]) : undefined));
const built = (bytes: Uint8Array) => {
  const secs = classify(readDocx(bytes)).sections.map((s, i) => ({ ...s, id: String(i), fixes: {} }));
  return [...new Set(secs.filter((s) => s.kind === "worksheet").map((s) => s.lesson_no!))].map((no) => {
    const own = secs.filter((s) => s.lesson_no === no);
    const keys = secs.filter((s) => s.kind === "answer_key" && s.chapter_no === own[0].chapter_no);
    return { no, own, rows: keys.flatMap((k) => keyRows(k.blocks, {})), items: generate({ no, title: own[0].lesson_title }, own, keys) };
  });
};

describe("reading answers", () => {
  it.each([
    ["True", "truefalse", "true", ""], ["False. The first step is $3-1$.", "truefalse", "false", ""], ["Yes", "mcq", "0", ""],
    ["x = 355", "numeric", "355", "x ="], ["$x=\\frac{11}{8}$", "numeric", "11/8", "x ="], ["$-\\frac{1}{4}$", "numeric", "-1/4", ""], ["6 789.", "numeric", "6789", ""],
    ["$\\frac{21}{56}$", "text", "21/56", ""], ["85 students.", "numeric", "85", "students"], ["437 500 VND", "numeric", "437500", "VND"], ["\\$97.50", "numeric", "97.50", "$"], ["40%", "numeric", "40", "%"],
    ["$2\\frac{1}{4}$ pounds", "numeric", "9/4", "pounds"], ["$24$ hours", "numeric", "24", "hours"], ["$-2$", "numeric", "-2", ""],
    ["$2x$", "open", "$2x$", ""], ["198 or 199", "open", "198 or 199", ""], ["10, 15, 25", "open", "10, 15, 25", ""], ["Mai: True. Nam: False.", "open", "Mai: True. Nam: False.", ""],
    ["Quotient 21, remainder 0.", "open", "Quotient 21, remainder 0.", ""], ["$x^{2}$", "open", "$x^{2}$", ""], ["$2\\cdot 3$", "open", "$2\\cdot 3$", ""], ["", "open", "", ""],
  ])("%s", (source, type, answer, unit) => expect(marking(source)).toMatchObject({ type, answer, unit }));
  it("never borrows the answers of a similar lesson", () => {
    const rows = ["02. Natural numbers", "04. Addition and Subtraction of natural numbers", "07. Functions"].map((label) => ({ label, text: "", at: "1" }));
    expect(keyFor(rows, 4, "Addition and subtraction of natural numbers")?.label).toMatch(/^04/);
    expect(keyFor(rows, 5, "Multiplication and division of natural numbers")).toBeUndefined();
    expect(keyFor(rows, 7, "Linear functions and graphs")).toBeUndefined();
  });
  it("splits exercises and parts, never inside a formula", () => {
    expect(splitParts("Find: a) $f(a) =2$; b) 3")).toEqual({ intro: "Find:", parts: [{ label: "a", text: "$f(a) =2$;" }, { label: "b", text: "3" }] });
    const key = splitKey("Ex 1. a) True; b) False.\nEx 2. 7 m");
    expect(key.get(1)!.parts.map((p) => p.text)).toEqual(["True;", "False."]);
    expect(key.get(2)!.whole).toBe("7 m");
  });
});

describe("pronunciation and speech", () => {
  it("gives IPA only for words it knows", () => {
    expect(ipa("denominator")).toBe("/dɪˈnɒmɪˌneɪtə/");
    expect(ipa("linear equation (n)")).toMatch(/^\/ˈlɪn.* ɪˈkweɪʒən\/$/);
    expect(ipa("angles")).toBe("/ˈæŋɡəlz/");
    expect(ipa("blorptic angle")).toBe("");
    expect(ipa("$x$-axis")).toBe("");
  });
  it("reads formulas in words, or not at all", () => {
    expect(mathToSpeech("\\frac{3}{5}")).toBe("3 over 5");
    expect(mathToSpeech("x^{2}+2x\\ge 0")).toBe("x squared plus 2 x is greater than or equal to 0");
    expect(mathToSpeech("\\widehat{ABC}=60^{\\circ}")).toBe("angle A B C equals 60 degrees");
    expect(mathToSpeech("\\begin{array}{c}x\\end{array}")).toBe("");
    expect(textToSpeech("The pen costs \\$5 and $x=2$.")).toBe("The pen costs 5 dollars and x equals 2.");
  });
});

describe("activities from the source", () => {
  const [{ own, items }] = built(makeDocx());
  it("takes questions, answers and explanations from the file", () => {
    expect(items.find((i) => i.source_key === "ex1")).toMatchObject({ step: "practice", type: "open", answer: "The first." });
    // No answer in the key: the question stays, without an invented answer.
    expect(items.find((i) => i.source_key === "ex2")).toMatchObject({ type: "open", answer: "" });
  });
  it("splits worked examples into problem and solution", () => {
    expect(own.some((s) => s.kind === "worked_examples" && splitExamples(s.blocks, {}))).toBe(false);
    const p = (s: string) => ({ k: "p" as const, at: s, runs: [{ t: "x" as const, s }] });
    expect(splitExamples(["Example 1. Find x.", "Solution:", "Step one.", "Step two."].map(p), {})).toMatchObject([{ problem: [{ at: "Example 1. Find x." }], solution: [{ at: "Step one." }, { at: "Step two." }] }]);
  });
});

describe.each([6, 7, 8, 9])("sample document, grade %i", (grade) => {
  const file = `tests/samples/${grade}.docx`;
  it.skipIf(!existsSync(file))("builds sound questions for every lesson", () => {
    const lessons = built(new Uint8Array(readFileSync(file)));
    const all = lessons.flatMap((l) => l.items);
    for (const l of lessons) {
      expect(l.items.length, `lesson ${l.no}`).toBeGreaterThan(5);
      expect(new Set(l.items.map((i) => i.source_key)).size, `lesson ${l.no}`).toBe(l.items.length);
    }
    for (const i of all.filter((x) => x.type === "mcq")) expect(i.options![Number(i.answer)]).toBeTruthy();
    if (process.env.OUT) {
      const n: Record<string, number> = {};
      for (const i of all) { const k = `${i.step}:${i.type}${i.step === "practice" && !i.answer ? ":noanswer" : ""}`; n[k] = (n[k] ?? 0) + 1; }
      const ex = lessons.flatMap((l) => l.own.filter((s) => s.kind === "worked_examples").map((s) => splitExamples(s.blocks, {})));
      const words = lessons.flatMap((l) => l.own.filter((s) => s.kind === "vocabulary").flatMap((s) => s.items.map((x) => String(x.en))));
      const talk = lessons.flatMap((l) => l.own.filter((s) => s.kind === "expressions").flatMap((s) => s.items.map((x) => String(x.en))));
      writeFileSync(`${process.env.OUT}${grade}.txt`, `${JSON.stringify(n)} examples ${ex.filter(Boolean).length}/${ex.length} ipa ${words.filter((w) => ipa(w)).length}/${words.length} speech ${talk.filter((x) => textToSpeech(x)).length}/${talk.length}\nNO IPA ${words.filter((w) => !ipa(w)).join(" ¦ ")}\nNO SPEECH ${talk.filter((x) => !textToSpeech(x)).join(" ¦ ")}\n` + all.filter((i) => i.step === "practice").map((i) => `${i.source_key} ${i.type} [${i.answer}] {${i.unit}} <- ${i.explanation_en} | ${i.prompt_en.replace(/\n/g, "⏎").slice(0, 110)}`).join("\n") + "\nROWS " + lessons.map((l) => `${l.no}. ${l.own[0].lesson_title} -> ${keyFor(l.rows, l.no, l.own[0].lesson_title)?.label}`).join("\n") + "\nIPA " + words.map((w) => w + " " + ipa(w)).join(" ¦ "));
    }
  });
});
