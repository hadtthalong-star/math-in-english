import { describe, expect, it } from "vitest";
import type { Block } from "../import/types";
import { imagePaths, imageTokens, parsePlan, reflectionQuestions, taught, teacherQuotes, template, toPieces } from "./plan";
import { Question } from "./schema";
import { fromWorksheet } from "./sheet";
import { planSlides, sheetSlides, splitPieces } from "./slides";
import { matches } from "./bank";

let n = 0;
const p = (s: string, b?: 1): Block => ({ k: "p", at: String(n++), runs: [{ t: "x", s, ...(b && { b }) }] });
const table = (rows: string[][]): Block => ({ k: "t", at: String(n++), rows: rows.map((r) => r.map((c) => ({ blocks: c.split("\n").map((s) => p(s)) }))) });

const lesson = [
  p("PART 1 – LESSON RATIONALE AND CURRICULUM ALIGNMENT", 1), p("1. Lesson Rationale", 1), p("Why."), p("2. Expected Learning Outcomes", 1), p("• Compare."), p("3. Mathematical Competencies", 1), table([["Competency", "Evidence in the lesson"], ["Reasoning", "x"]]),
  p("PART 2. CONCEPTUAL FRAMEWORK AND LEARNING EXPECTATIONS"), p("4. Big Idea and Essential Question"), p("Idea"), p("5. Success Criteria"), p("- I can add."), p("6. Key Mathematical Knowledge"), p("k"), p("7. Mathematical Vocabulary"), p("v"), p("8. Anticipated Difficulties and Teacher Responses"), p("d"),
  p("PART 3  FEI LEARNING PROCESS"), p("PHASE 1  LAUNCH  15 minutes"), p("Task."), p("Expected insight. Secret."), p("PHASE 2 – INVESTIGATION"), p("Activity 1  Look"), p("1. Decide whether it is true."), p("5. Success is near"), p("Activity 2. Do"), p("x"), p("PHASE 3 – SYNTHESIS (10–15 minutes)"), p("s"),
  p("PART 4. ASSESSMENT"), p("9. Formative Assessment"), p("f"), p("10. Exit Ticket"), p("a) 1 + 1?"), p("Answers. 2"), p("11. Differentiated Practice"), p("Foundation", 1), p("Do A."), p("Suggested solution:"), p("It is A."), p("Challenge", 1), p("Do B."), p("12. Home Learning"), p("h"), p("13. Teacher Reflection"), p("• Did students compare well?"), p("14. Suggested Teacher Notes"), p("n"),
];

describe("lesson plans", () => {
  const parts = parsePlan("lesson_plan", lesson, {});
  it("keep every part of the original structure, in order", () => {
    expect(parts.map((x) => x.key)).toEqual(["rationale", "outcomes", "competencies", "big_idea", "criteria", "knowledge", "vocabulary", "difficulties", "launch", "investigation", "activity1", "activity2", "synthesis", "formative", "exit", "practice", "home", "reflection", "notes"]);
    expect(parts.filter((x) => !x.key.startsWith("activity")).map((x) => x.key)).toEqual(template("lesson_plan").map((x) => x.key));
    expect(parts.map((x) => x.minutes).filter(Boolean)).toEqual([15, 15]);
    expect(parts.find((x) => x.key === "exit")!.group).toMatch(/^PART 4/);
  });
  it("do not mistake numbered exercises for headings", () => expect(parts.find((x) => x.key === "activity1")!.pieces).toEqual([{ text: "1. Decide whether it is true.\n5. Success is near" }]));
  it("give the steps to tick off and the reflection questions", () => {
    expect(taught(parts).map((x) => x.key)).toEqual(["launch", "activity1", "activity2", "synthesis", "exit"]);
    expect(reflectionQuestions(parts)).toEqual(["Did students compare well?"]);
  });
  it("keep answers and teacher notes off the slides students see", () => {
    const seen = JSON.stringify(planSlides(parts).filter((s) => !s.teacher));
    for (const secret of ["Secret", "Answers", "It is A", "Why.", '"n"']) expect(seen).not.toContain(secret);
    for (const open of ["Task.", "1 + 1?", "Do A.", "Do B.", "I can add."]) expect(seen).toContain(open);
  });
  it("keep a differently built plan whole", () => {
    const other = parsePlan("lesson_plan", [p("I. Learning objectives", 1), p("1. Knowledge", 1), p("a"), p("II. Teaching resources", 1), p("b")], {});
    expect(other.map((x) => x.title)).toEqual(["I. Learning objectives", "1. Knowledge", "II. Teaching resources"]);
  });
});

describe("segment plans", () => {
  const parts = parsePlan("segment_plan", [p("a) Objectives: Students add."), p("b) Content"), p("c"), p("c) Expected outcomes: They add."), p("d) Organisation:"),
    table([["TEACHER AND STUDENTS’ ACTIVITIES", "EXPECTED OUTCOMES"], ["Step 1. Assign the learning task (1 minute)\nTeacher asks: “What do you notice about these numbers?”", "Nine"], ["Step 2. Perform the learning task (3 minutes)\n- “Write the rule in your notebook.”", "Ten"]])], {});
  it("split at a) to d) and at the steps", () => {
    expect(parts.map((x) => [x.key, x.minutes])).toEqual([["objectives", undefined], ["content", undefined], ["outcomes", undefined], ["step1", 1], ["step2", 3]]);
    expect(parts[0].pieces).toEqual([{ text: "Students add." }]);
    expect(parts[4].pieces).toMatchObject([{ rows: [["TEACHER AND STUDENTS’ ACTIVITIES", "EXPECTED OUTCOMES"], [expect.stringContaining("Step 2"), "Ten"]] }]);
  });
  it("hide the outcomes column on slides", () => expect(JSON.stringify(planSlides(parts).filter((s) => !s.teacher))).not.toMatch(/Nine|Ten|They add/));
  it("give the teacher's own words by purpose", () => expect(teacherQuotes(parts).map((x) => [x.category, x.text])).toEqual([["discuss", "What do you notice about these numbers?"], ["assign", "Write the rule in your notebook."]]));
});

describe("pieces", () => {
  it("write a merged cell once and keep pictures with their path", () => {
    const t: Block = { k: "t", at: "9", rows: [[{ blocks: [p("wide")], cs: 2 }], [{ blocks: [p("a")] }, { blocks: [{ k: "p", at: "9.1", runs: [{ t: "i", name: "f.png", w: 10, h: 20 }] }] }]] };
    expect(toPieces([t], {}, ["src/media/f.png"])).toEqual([{ rows: [["wide", ""], ["a", "[[image:src/media/f.png|10|20|]]"]] }]);
    expect(imageTokens([t], ["src/media/f.png"])).toHaveLength(1);
    expect(imagePaths(toPieces([t], {}, ["src/media/f.png"]))).toEqual(["src/media/f.png"]);
  });
  it("use corrections", () => expect(toPieces([{ k: "p", at: "z", runs: [{ t: "x", s: "bad" }] }], { z: "good" })).toEqual([{ text: "good" }]));
  it("hide answer columns only", () => expect(splitPieces([{ rows: [["Task", "Answer", "Hint"], ["1", "2", "3"]] }])).toEqual({ open: [{ rows: [["Task", "Hint"], ["1", "3"]] }], away: [{ text: "2" }] }));
});

describe("worksheets", () => {
  const q = { type: "numeric", prompt: "Q", options: [], unit: "", answer: "3/4", explanation: "" };
  it("accept only answers that can be marked", () => {
    for (const answer of ["-3", "0,5", "3/4", "2 1/2", "−7"]) expect(Question.safeParse({ ...q, answer }).success).toBe(true);
    for (const answer of ["", "x = 3", "3/0", ",5", "*3"]) expect(Question.safeParse({ ...q, answer }).success).toBe(false);
    expect(Question.safeParse({ ...q, type: "mcq", options: ["a", "b"], answer: "2" }).success).toBe(false);
    expect(Question.safeParse({ ...q, type: "truefalse", answer: "True" }).success).toBe(false);
  });
  it("come from the original with the answers of the same lesson", () => {
    const sheet = { id: "w", kind: "worksheet" as const, fixes: {}, assets: ["s/a.png"], blocks: [p("Exercise 1. Calculate 2 + 3."), { k: "p", at: "pic", runs: [{ t: "i", name: "a.png", w: 5, h: 5 }] } as Block, p("Exercise 2. Explain why.")] };
    const key = { id: "k", kind: "answer_key" as const, fixes: {}, blocks: [table([["Lesson", "Answers"], ["Lesson 1. Sum", "Ex 1: 5. Ex 2: Because."]])] };
    const at = (key.blocks[0] as { rows: { blocks: Block[] }[][] }).rows[1][0].blocks[0].at;
    const linked = fromWorksheet({ no: 1, title: "Sum" }, sheet, [key], [{ worksheet_id: "w", key_id: "k", key_at: at }]);
    expect(linked.questions).toHaveLength(2);
    expect(linked.questions[0].prompt).toContain("[[image:s/a.png");
    expect(fromWorksheet({ no: 1, title: "Sum" }, sheet, [], []).questions.every((x) => x.answer === "")).toBe(true);
  });
  it("keep exercises that sit in a table beside a picture", () => {
    const sheet = { id: "w", kind: "worksheet" as const, fixes: {}, assets: [], blocks: [p("4. Worksheet"), table([["Exercise 1. Name the edges.", ""]])] };
    expect(fromWorksheet({ no: 1, title: "" }, sheet, [], [])).toMatchObject({ intro: "", questions: [{ type: "open", prompt: "Name the edges." }] });
  });
  it("show each answer after its question, for the teacher only", () => expect(sheetSlides([{ ...q, type: "mcq", options: ["a", "b"], answer: "1" }]).map((s) => [s.teacher, s.pieces])).toEqual([[undefined, [{ text: "Q\n**A.** a\n**B.** b" }]], [true, [{ text: "b" }]]]));
});

it("search ignores accents and case", () => {
  expect(matches("phan so", "Phân số", "fraction")).toBe(true);
  expect(matches("DUONG tron", "đường tròn")).toBe(true);
  expect(matches("phan xyz", "Phân số")).toBe(false);
});
