"use client";

import { useT } from "./lang";
import { MathInline } from "./math-text";

type Props = {
  question: { id: string; type: string; options: string[]; unit?: string };
  value: string;
  /** `typed` is true for free text, where callers may want to wait before saving. */
  onChange: (value: string, typed: boolean) => void;
  onBlur?: () => void;
  describedBy?: string;
};

/** Radio buttons, a short box or a writing box, by question type. */
export function AnswerInput({ question: q, value, onChange, onBlur, describedBy }: Props) {
  const { t } = useT();
  if (q.type === "numeric" || q.type === "text")
    return (
      <label className="clear-both mt-4 block max-w-xs">
        <span className="label">{q.type === "text" ? t("Câu trả lời", "Your answer") : t("Đáp số", "Your answer")}{q.unit && ` (${q.unit})`}</span>
        <input className="field" autoComplete="off" maxLength={q.type === "text" ? 200 : 60} aria-describedby={describedBy} placeholder={q.type === "text" ? undefined : t("Ví dụ: -3; 0,5; 3/4", "Examples: -3, 0.5, 3/4")} value={value} onChange={(e) => onChange(e.target.value, true)} onBlur={onBlur} />
      </label>
    );
  if (q.type === "open")
    return (
      <label className="clear-both mt-4 block">
        <span className="label">{t("Bài viết của em (thầy cô chấm)", "Your written answer (marked by your teacher)")}</span>
        <textarea className="field min-h-36" lang="en" maxLength={5000} aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.target.value, true)} onBlur={onBlur} />
      </label>
    );
  const choices = q.type === "mcq" ? q.options.map((o, i) => [String(i), o]) : [["true", "True"], ["false", "False"]];
  return (
    <div className="clear-both mt-4 grid gap-2 sm:grid-cols-2">
      {choices.map(([v, text]) => (
        <label key={v} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-line px-4 py-2 has-checked:border-navy has-checked:bg-gold-soft">
          <input type="radio" className="size-4 accent-navy" name={q.id} value={v} checked={value === v} onChange={() => onChange(v, false)} />
          <span lang="en"><MathInline text={text} /></span>
        </label>
      ))}
    </div>
  );
}
