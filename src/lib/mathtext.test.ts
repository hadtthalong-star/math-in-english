import { describe, expect, it } from "vitest";
import { fromLocalInput, toLocalInput } from "./lang";
import { parseBlocks, parseInline, renderMath } from "./mathtext";
import { outOfTen } from "./types";

describe("parseInline", () => {
  it("splits text, bold and math", () => {
    expect(parseInline("Solve **now** $x^2=4$.")).toEqual([
      { kind: "text", value: "Solve " },
      { kind: "bold", value: "now" },
      { kind: "text", value: " " },
      { kind: "math", value: "x^2=4" },
      { kind: "text", value: "." },
    ]);
  });
  it("keeps escaped and lone dollars as text", () => {
    expect(parseInline("It costs \\$5")).toEqual([{ kind: "text", value: "It costs $5" }]);
    expect(parseInline("5$ only")).toEqual([{ kind: "text", value: "5$ only" }]);
  });
});

describe("parseBlocks", () => {
  it("reads headings, lists, display math and paragraphs", () => {
    const kinds = parseBlocks("## Title\nText\n- a\n- b\n\n$$x=1$$\n\nEnd").map((b) => b.kind);
    expect(kinds).toEqual(["heading", "paragraph", "list", "display", "paragraph"]);
  });
});

describe("renderMath", () => {
  it("renders and never throws on bad input", () => {
    expect(renderMath("\\frac{1}{2}")).toContain("katex");
    expect(() => renderMath("\\frac{")).not.toThrow();
  });
  it("does not emit links or raw HTML", () => {
    expect(renderMath("\\href{javascript:alert(1)}{x}")).not.toContain("<a ");
    expect(renderMath("\\text{<img src=x>}")).not.toContain("<img");
  });
});

it("round-trips Vietnam local time", () => {
  expect(fromLocalInput("2027-01-05T07:30")).toBe("2027-01-05T00:30:00.000Z");
  expect(toLocalInput("2027-01-05T00:30:00.000Z")).toBe("2027-01-05T07:30");
});

it("converts to a ten-point mark", () => {
  expect(outOfTen(2, 3)).toBe(6.7);
  expect(outOfTen(0, 0)).toBe(0);
});
