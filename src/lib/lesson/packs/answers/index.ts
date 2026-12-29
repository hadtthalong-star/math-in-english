import { g6 } from "./g6";
import { g7 } from "./g7";
import { g8 } from "./g8";
import { g9 } from "./g9";

/** Lesson -> exercise of the worksheet -> model answer in English. */
export type Answers = Record<number, Record<string, string>>;

/** Model answers for exercises that have none in the original. Drafted by AI: a teacher reads and saves each one. */
const ALL: Record<string, Answers> = {
  afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a: g6,
  d3cdd8cb437068f00fad4f4224ab37833fcc793ce7a916b7f2bcea3f6a0dcac6: g7,
  "756444b0976f48899e06ac026f45934fa634a2c6adce77f4c803bdb0aed9c933": g8,
  "3dd297faeab499c57f8bab8d21e12e9a9dec056ed0cbd851fca806cd3c278869": g9,
};
export const answersFor = (sha256: string | undefined, lesson: number | null): Record<string, string> => ALL[sha256 ?? ""]?.[lesson ?? 0] ?? {};
