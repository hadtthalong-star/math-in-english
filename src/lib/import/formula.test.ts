import { describe, expect, it } from "vitest";
import { answerClash, falseEquality, hasGap, value } from "./formula";

describe("value", () => {
  it.each([
    ["66\\ +\\ 289 + 134", 489], ["2\\ 895+6\\ 789", 9684], ["2^{3}\\cdot 5", 40], ["-3^{2}", -9], ["\\left( -3\\right) ^{2}", 9], ["\\frac{1}{2}+\\frac{1}{3}", 5 / 6],
    ["\\sqrt{49}", 7], ["\\sqrt[3]{-8}", -2], ["12:4\\times 3", 9], ["50\\%", 0.5], ["1.5-2", -0.5], ["2(3+4)", 14],
  ])("%s", (tex, n) => expect(value(tex)).toBeCloseTo(n, 9));
  it.each(["2\\frac{1}{2}", "0.(3)", "x+1", "3,5", "5\\text{ cm}", "\\pi", "2+", "", "1/0"])("leaves %s alone", (tex) => expect(value(tex)).toBeNull());
  it("reads letters it is given", () => expect(value("3x^{2}-x(x+1)", { x: 2 })).toBe(6));
});

describe("checks", () => {
  it("finds the wrong step of a calculation", () => {
    expect(falseEquality("12+5=17=10+8.")).toBe("17 = 10+8");
    for (const fine of ["(66+134)+(289+311)=200+600=800", "x+1=5", "10:3=3.33", "S=12", "2=x=3"]) expect(falseEquality(fine)).toBeNull();
  });
  it("puts the answer into the equation", () => {
    expect(answerClash("Solve $4x-20=0$;", "$x=5$,")).toBeNull();
    expect(answerClash("Solve $4x-20=0$;", "$x=4$,")).toBe("x = 4: 4x-20=0");
    expect(answerClash("$\\left( x-3\\right) \\left( 2x+1\\right) =0$", "$x=3$ or $x=\\frac{1}{2}$")).toContain("\\frac{1}{2}");
  });
  it("does not judge what it cannot be sure of", () => {
    expect(answerClash("Find $m$ so that $x=2$ is a solution of $x+2m=10+mx-4$.", "$m=42$")).toBeNull();
    expect(answerClash("Solve $x+y=3$", "$x=1$")).toBeNull();
    expect(answerClash("Is $2+2=4$ true?", "$x=1$")).toBeNull();
  });
  it("sees empty slots", () => {
    expect(["\\frac{}{2}", "\\sqrt{ }", "x^{}"].every(hasGap)).toBe(true);
    expect(["\\frac{1}{2}", "x^{2}", "\\sqrt[3]{8}"].some(hasGap)).toBe(false);
  });
});
