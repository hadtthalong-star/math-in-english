"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { checkItem, type Checked } from "@/actions/lesson";
import { MISTAKES, type Item } from "@/lib/lesson/steps";
import { AnswerInput } from "../answer-input";
import { useT } from "../lang";
import { MathInline, MathText } from "../math-text";
import { answerText } from "./answer-text";

export type Hint = { words: { en: string; vi: string }[]; text?: string; href?: string; link?: string };
type Props = {
  item: Item;
  heading: string;
  /** False when the question already stands above, in the original worksheet. */
  prompt: boolean;
  hint: Hint;
  /** The student's latest answer from an earlier visit. */
  before?: { response: string; correct: boolean | null };
  preview?: boolean;
};

export function ItemCard({ item, heading, prompt, hint, before, preview }: Props) {
  const { t } = useT();
  const router = useRouter();
  const open = item.type === "open";
  const [value, setValue] = useState(open ? (before?.response ?? "") : "");
  const [result, setResult] = useState<Checked | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const send = (options: { reveal?: boolean; self?: boolean } = {}) =>
    start(async () => {
      const r = await checkItem(item.id, value, options).catch(() => ({ error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again."), result: undefined }));
      setError(r.error ?? "");
      if (!r.result) return;
      setRevealed(!!options.reveal);
      setResult(options.self === undefined ? r.result : { ...r.result, correct: options.self });
      if (r.result.step_done) router.refresh();
    });
  const hasHint = hint.words.length > 0 || !!hint.text || !!item.hint_en || !!item.hint_vi || !!hint.href;
  const explained = result && (result.correct || revealed || open);
  const explanation = result && (result.explanation_en || result.explanation_vi);
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (value.trim()) send(); }}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-extrabold">
          {heading}
          {before && !result && (
            <span className={`ml-2 text-sm font-semibold ${before.correct ? "text-[var(--color-right)]" : "text-navy-soft"}`}>
              {before.correct ? t("Đã làm đúng", "Solved") : before.correct === false ? t("Lần trước chưa đúng", "Not right last time") : t("Đã trả lời", "Answered")}
            </span>
          )}
        </h3>
        {hasHint && !explained && (
          <button type="button" aria-expanded={help} className="btn btn-line btn-sm" onClick={() => setHelp(!help)}>{help ? t("Ẩn gợi ý", "Hide hint") : t("Gợi ý", "Hint")}</button>
        )}
      </div>
      {prompt && <div className="whitespace-pre-line"><MathText lang="en" text={item.prompt_en} /></div>}
      {item.prompt_vi && <div className="tr mt-2 text-navy-soft"><MathText lang="vi" text={item.prompt_vi} /></div>}
      {help && !explained && (
        <div className="mt-3 space-y-2 rounded-lg bg-gold-soft p-4">
          {(item.hint_en || item.hint_vi) && <p><MathInline text={t(item.hint_vi || item.hint_en, item.hint_en || item.hint_vi)} /></p>}
          {hint.text && <p lang="en"><MathInline text={hint.text} /></p>}
          {hint.words.length > 0 && <ul>{hint.words.map((w) => <li key={w.en}><strong lang="en"><MathInline text={w.en} /></strong>: <span lang="vi"><MathInline text={w.vi} /></span></li>)}</ul>}
          {hint.href && <p><Link className="link" href={hint.href}>{hint.link}</Link></p>}
        </div>
      )}
      <fieldset disabled={pending || preview || (!!result && !open)}>
        {open ? (
          <label className="mt-4 block">
            <span className="label">{t("Bài làm của em", "Your answer")}</span>
            <textarea className="field" lang="en" rows={3} maxLength={5000} value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
        ) : <AnswerInput question={item} value={value} onChange={setValue} />}
      </fieldset>
      <div aria-live="polite">
        {result && (
          <div className="mt-4 space-y-2 rounded-lg bg-mist p-4">
            {result.correct !== null && (
              <p className={`font-bold ${result.correct ? "text-[var(--color-right)]" : "text-wrong"}`}>{result.correct ? t("Đúng rồi!", "Correct!") : t("Chưa đúng.", "Not correct.")}</p>
            )}
            {!explained && result.mistake && <p>{t(...MISTAKES[result.mistake])}</p>}
            {!explained && result.note && <p>{t("Em đang chọn", "You chose")}: <MathInline text={result.note} /></p>}
            {explained && result.answer && (open || revealed) && <div><strong>{t("Đáp án", "Answer")}: </strong><span lang="en" className="whitespace-pre-line"><MathInline text={answerText(item, result.answer)} /></span></div>}
            {explained && open && !result.answer && <p>{t("Tài liệu chưa có đáp án cho câu này. Bài làm đã được lưu, giáo viên của em xem được.", "The source has no answer for this one. Your work is saved and your teacher can read it.")}</p>}
            {explained && explanation && <div><MathText text={t(result.explanation_vi || result.explanation_en!, result.explanation_en || result.explanation_vi!)} /></div>}
            {explained && item.ai && <p className="text-sm text-navy-soft">{t("Gợi ý hoặc lời giải có phần do AI soạn, giáo viên đã duyệt.", "Part of the hint or explanation was drafted by AI and approved by a teacher.")}</p>}
          </div>
        )}
        {error && <p className="mt-3 font-semibold text-wrong">{error}</p>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {result && open && result.answer && result.correct === null ? (
          <>
            <button key="yes" type="button" className="btn" disabled={pending} onClick={() => send({ self: true })}>{t("Em làm đúng", "I got it right")}</button>
            <button key="no" type="button" className="btn btn-line" disabled={pending} onClick={() => send({ self: false })}>{t("Em làm chưa đúng", "I got it wrong")}</button>
          </>
        ) : result ? (
          <>
            <button key="again" type="button" className="btn btn-line" onClick={() => { setResult(null); setRevealed(false); if (!open) setValue(""); }}>{t("Làm lại", "Try again")}</button>
            {!explained && <button key="reveal" type="button" className="btn btn-line" disabled={pending} onClick={() => send({ reveal: true })}>{t("Xem đáp án", "Show the answer")}</button>}
          </>
        ) : (
          <button key="check" className="btn" disabled={pending || preview || !value.trim()}>{pending ? t("Đang kiểm tra…", "Checking…") : open ? t("Lưu và đối chiếu đáp án", "Save and compare") : t("Kiểm tra", "Check")}</button>
        )}
      </div>
    </form>
  );
}
