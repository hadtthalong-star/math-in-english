import type { SuggestionFields } from "../ai";
import type { Kind } from "../../import/types";
import type { Step } from "../steps";
import { g6l27 } from "./g6-l27";

export type PackItem = {
  key: string; step: Step; type: "mcq" | "truefalse" | "numeric" | "text"; prompt_en: string; prompt_vi: string; options?: string[]; notes?: string[]; answer: string; unit?: string;
  explanation_en: string; explanation_vi: string;
};
/** Additions prepared for one original lesson. They were drafted by AI, so a teacher approves every part before students see it. */
export type Pack = {
  /** Fingerprint of the original file: paragraph positions are only right for this one. */
  sha256: string; lesson: number; title_vi: string;
  /** Things in the original the teacher should look at. */
  notes: [vi: string, en: string][];
  lines: Partial<Record<Kind, Record<string, string>>>;
  /** By the key of the question built from the original. */
  fill: Record<string, Omit<SuggestionFields, "answer">>;
  items: PackItem[];
};

const PACKS: Pack[] = [g6l27];
export const packFor = (sha256: string | undefined, lesson: number | null) => PACKS.find((p) => p.sha256 === sha256 && p.lesson === lesson);
