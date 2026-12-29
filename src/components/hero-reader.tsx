"use client";

import { useState } from "react";
import { useT } from "./lang";
import { Speak } from "./speak";

type Sample = { grade: number; html: string; en: string; vi: string };

/** Pick a grade, see its formula, read it in English, hear it. */
export function HeroReader({ samples }: { samples: Sample[] }) {
  const { t } = useT();
  const [i, setI] = useState(samples.length - 1);
  const s = samples[i];
  return (
    <div className="rounded-2xl bg-white p-5 text-navy sm:p-8">
      <div role="group" aria-label={t("Chọn lớp", "Choose a grade")} className="flex flex-wrap gap-2">
        {samples.map((x, j) => (
          <button key={x.grade} type="button" aria-pressed={i === j} onClick={() => setI(j)} className={`btn btn-sm ${i === j ? "" : "btn-line"}`}>
            {t("Lớp", "Grade")} {x.grade}
          </button>
        ))}
      </div>
      <div className="flex min-h-36 items-center justify-center overflow-x-auto py-6 text-2xl sm:text-3xl" dangerouslySetInnerHTML={{ __html: s.html }} />
      <div aria-live="polite" className="min-h-28 border-l-4 border-gold pl-4">
        <p lang="en" className="text-lg font-bold">{s.en}</p>
        <p lang="vi" className="mt-1 text-navy-soft">{s.vi}</p>
      </div>
      <Speak key={i} text={s.en} label={t("Nghe cách đọc", "Hear it read")} className="btn btn-gold mt-4" />
    </div>
  );
}
