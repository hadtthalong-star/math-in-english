import { z } from "zod";
import { answerValid } from "./question";

// Checks on what the browser or AI sends. Kept apart so that pages do not load the checking library.
const Shape = z.object({
  k: z.enum(["point", "segment", "dashed", "arrow", "circle", "polygon", "angle", "text", "axes"]),
  p: z.array(z.tuple([z.number().min(-50).max(700), z.number().min(-50).max(500)])).min(1).max(20),
  s: z.string().max(60).optional(),
});
/** Drawings of a worksheet by the storage path of their picture. */
const Drawings = z.record(z.string().max(200), z.array(Shape).max(200));
export const Question = z.object({
  type: z.enum(["mcq", "truefalse", "numeric", "text", "open"]),
  prompt: z.string().trim().min(1).max(5000),
  options: z.array(z.string().trim().min(1).max(500)).max(6),
  unit: z.string().trim().max(40),
  answer: z.string().trim().max(5000),
  explanation: z.string().trim().max(5000),
  prompt_vi: z.string().trim().max(5000).default(""),
  options_vi: z.array(z.string().trim().max(500)).max(6).default([]),
  /** Stays with the question while it is edited and moved, so that its origin is not lost. */
  key: z.string().max(40).default(""),
  origin: z.enum(["source", "ai", "translated", "teacher"]).default("teacher"),
  section: z.union([z.literal(""), z.uuid()]).default(""),
  label: z.string().max(200).default(""),
  edited: z.boolean().default(false),
  /** Fields that AI filled in later, whatever the origin of the question. */
  ai: z.array(z.enum(["answer", "explanation", "prompt_vi"])).max(3).default([]),
  checked: z.boolean().default(false),
  /** The original had a picture that could not be taken over. */
  picture: z.boolean().default(false),
}).refine(answerValid);
export const Sheet = z.object({ intro: z.string().trim().max(5000), questions: z.array(Question).max(60), lang: z.enum(["en", "bilingual"]).default("en"), drawings: Drawings.default({}) });
export type SheetContent = z.infer<typeof Sheet>;
