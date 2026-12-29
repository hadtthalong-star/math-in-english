import { z } from "zod";
import { ENGLISH, LEVELS, MATHS, MODES, SHEETS, TYPES } from "./studio";

const keys = <K extends string>(o: Record<K, unknown>) => Object.keys(o) as [K, ...K[]];

/** The request form of the Worksheet Studio, checked on the server. */
export const SpecForm = z.object({
  mode: z.enum(keys(MODES)), grade: z.coerce.number().int().min(6).max(9), lesson: z.string().max(400), sheet: z.enum(keys(SHEETS)), count: z.coerce.number().int().min(1).max(30),
  maths: z.enum(keys(MATHS)), english: z.enum(keys(ENGLISH)), levels: z.array(z.enum(keys(LEVELS))).min(1), lang: z.enum(["en", "bilingual"]), types: z.array(z.enum(TYPES)).min(1),
  goals: z.array(z.string().trim().min(1).max(500)).max(20), request: z.string().trim().max(3000).default(""),
});
