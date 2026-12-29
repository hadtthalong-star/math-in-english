import type { Vocab } from "@/lib/types";
import { spoken } from "@/lib/lesson/speech";
import { MathInline } from "./math-text";
import { Speak } from "./speak";

export const WordList = ({ words }: { words: (Vocab & { id: string })[] }) => (
  <ul className="divide-y divide-line rounded-xl border border-line bg-white">
    {words.map((w) => (
      <li key={w.id} className="flex items-start justify-between gap-4 px-5 py-4">
        <div>
          <p>
            <span lang="en" className="font-bold whitespace-pre-line"><MathInline text={w.term_en} /></span>{" "}
            <span lang="en" className="text-sm text-navy-soft">{w.ipa}</span>
          </p>
          <p lang="vi" className="tr whitespace-pre-line"><MathInline text={w.meaning_vi} /></p>
          {w.example_en && <p lang="en" className="text-sm whitespace-pre-line text-navy-soft"><MathInline text={w.example_en} /></p>}
        </div>
        <Speak text={spoken(w.term_en)} />
      </li>
    ))}
  </ul>
);
