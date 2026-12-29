import type { Item } from "@/lib/lesson/steps";

/** An answer as a person would write it. */
export const answerText = (item: Pick<Item, "type" | "options" | "unit">, value: string) => {
  if (!value) return "–";
  if (item.type === "mcq") return item.options[Number(value)] ?? "–";
  if (item.type === "truefalse") return value === "true" ? "True" : "False";
  if (item.type === "open") return value;
  return value.split("|")[0] + (item.type === "numeric" && item.unit && !item.unit.endsWith("=") && !/[a-z%°$]/i.test(value) ? ` ${item.unit}` : "");
};
