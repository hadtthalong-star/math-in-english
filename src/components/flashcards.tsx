"use client";

import { useState } from "react";
import { spoken } from "@/lib/lesson/speech";
import type { Vocab } from "@/lib/types";
import { useT } from "./lang";
import { MathInline } from "./math-text";
import { Speak } from "./speak";

/** One pass through the words; anything marked "again" returns at the end. */
export function Flashcards({ words }: { words: Vocab[] }) {
  const { t } = useT();
  const [queue, setQueue] = useState(words);
  const [open, setOpen] = useState(false);
  const word = queue[0];
  const next = (again: boolean) => {
    setQueue(again ? [...queue.slice(1), word] : queue.slice(1));
    setOpen(false);
  };
  if (!word)
    return (
      <div className="card text-center">
        <p className="mb-4 font-semibold">{t(`Em đã thuộc cả ${words.length} từ.`, `You know all ${words.length} words.`)}</p>
        <button type="button" className="btn btn-line" onClick={() => setQueue(words)}>{t("Ôn lại từ đầu", "Go again")}</button>
      </div>
    );
  return (
    <div className="card text-center">
      <p className="text-sm text-navy-soft">{t(`Còn ${queue.length} từ`, `${queue.length} left`)}</p>
      <p lang="en" className="mt-4 text-2xl font-bold whitespace-pre-line"><MathInline text={word.term_en} /></p>
      <p lang="en" className="text-navy-soft">{word.ipa}</p>
      <div aria-live="polite" className="flex min-h-20 flex-col justify-center py-3">
        {open && (
          <>
            <p lang="vi" className="text-lg font-semibold whitespace-pre-line"><MathInline text={word.meaning_vi} /></p>
            <p lang="en" className="whitespace-pre-line text-navy-soft"><MathInline text={word.example_en} /></p>
          </>
        )}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Speak text={spoken(word.term_en)} className="btn btn-line" />
        {open ? (
          <>
            <button type="button" className="btn btn-line" onClick={() => next(true)}>{t("Chưa nhớ", "Again")}</button>
            <button type="button" className="btn btn-gold" onClick={() => next(false)}>{t("Đã nhớ", "Got it")}</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => setOpen(true)}>{t("Xem nghĩa", "Show meaning")}</button>
        )}
      </div>
    </div>
  );
}
