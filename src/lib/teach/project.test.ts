import { describe, expect, it } from "vitest";
import type { Block, Cell } from "../import/types";
import { bySkill, level, percent } from "../tests";
import { groupSize, parseProject, splitGroups } from "./project";

let n = 0;
const p = (s: string): Block => ({ k: "p", at: `p${++n}`, runs: [{ t: "x", s }] }) as Block;
const table = (rows: string[][]): Block => ({ k: "t", at: `t${++n}`, rows: rows.map((r) => r.map((c) => ({ blocks: [p(c)] }) as Cell)) }) as Block;
const text = (parts: ReturnType<typeof parseProject>["parts"], key: string) => parts.find((x) => x.key === key)?.pieces.map((x) => ("text" in x ? x.text : JSON.stringify(x.rows))).join("\n");

const body = () => [
  p("Chapter 2 – Shapes"), p("THE BRIDGE"), p("Overview"), p("Timeframe: 2 weeks"), p("Group Size: 3–5 students"), p("Final Products:"), p("A model"), p("A poster"), p("Suggested Materials: card"),
  p("Project goal"), p("Design a bridge."), p("Suggested contexts"), p("A park"), p("Suggested contents"), p("Measure it."), p("Rules of engagement"), p("Work together."),
  p("Q&A session: After the talk, answer questions."), p("1. Why triangles?"), p("Statistical and other words stay"), p("Suggested Mathematical Expressions"), p("The angle is …"),
  p("Assessment Rubric (10 points)"), table([["Criterion", "Description", "Points"], ["Accuracy", "All sums right", "6"], ["English", "Clear", "4 points"], ["Total", "", "10"]]), p("Optional Challenge: go further"),
];

describe("mini projects", () => {
  it("are split at the headings of the original", () => {
    const r = parseProject("The Bridge", body(), {});
    expect(r.parts.map((x) => x.key)).toEqual(["overview", "goal", "contents", "products", "rules", "qa", "expressions", "challenge"]);
    expect(text(r.parts, "products")).toBe("A model\nA poster");
    expect(text(r.parts, "overview")).toContain("Suggested Materials: card");
    expect(text(r.parts, "goal")).toContain("A park");
    expect(text(r.parts, "qa")).toContain("1. Why triangles?");
    expect(r.rubric).toEqual([{ en: "Accuracy: All sums right", vi: "", max: 6 }, { en: "English: Clear", vi: "", max: 4 }]);
    expect([r.total, r.missing]).toEqual([10, []]);
    expect(groupSize(r.parts)).toEqual([3, 5]);
  });
  it("keep text without a heading, and say what is missing", () => {
    const r = parseProject("X", [p("Only this line."), table([["Day", "Task"], ["1", "Plan"]])], {});
    expect(text(r.parts, "overview")).toContain("Only this line.");
    expect(text(r.parts, "overview")).toContain("Plan");
    expect(r.missing).toContain("Project Goal");
    expect(r.missing).toContain("Assessment Rubric");
  });
  it("keep an old equation as its picture, inside the sentence", () => {
    const b = { k: "p", at: "e", runs: [{ t: "x", s: "exactly " }, { t: "i", eq: 1, name: "f.svg", w: 14, h: 42, alt: "15" }, { t: "x", s: " of it" }] } as unknown as Block;
    expect(text(parseProject("X", [b], {}, ["s/media/f.svg"]).parts, "overview")).toBe("exactly [[image:s/media/f.svg|14|42|]] of it");
    expect(text(parseProject("X", [b], { e: "exactly $\\frac{1}{5}$ of it" }, ["s/media/f.svg"]).parts, "overview")).toBe("exactly $\\frac{1}{5}$ of it");
  });
  it("use a teacher's corrections", () => {
    const b = p("Overveiw text");
    expect(text(parseProject("X", [b], { [b.at]: "Overview text" }).parts, "overview")).toBe("Overview text");
  });
  it("make even groups and leave nobody out", () => {
    for (let k = 1; k < 45; k++) for (const size of [2, 3, 4, 5]) {
      const g = splitGroups(Array.from({ length: k }, (_, i) => i), size);
      expect(g.flat()).toHaveLength(k);
      expect(Math.max(...g.map((x) => x.length)) - Math.min(...g.map((x) => x.length))).toBeLessThanOrEqual(1);
    }
    expect(splitGroups([], 4)).toEqual([]);
  });
});

describe("skills", () => {
  it("are added up apart, without answers that are not marked yet", () => {
    const r = bySkill([{ skill: "word", points: 1, max_points: 2 }, { skill: "word", points: 1, max_points: 2 }, { skill: "paragraph", points: null, max_points: 4 }, { skill: "math", points: 0, max_points: 1 }]);
    expect(r).toEqual([{ skill: "word", points: 2, max_points: 4 }, { skill: "math", points: 0, max_points: 1 }]);
    const en = (_: string, e: string) => e;
    expect([percent(r[0]), level(80, en), level(50, en), level(49, en)]).toEqual([50, "Secure", "Developing", "Needs practice"]);
  });
});
