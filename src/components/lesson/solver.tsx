"use client";

import { useState, useTransition } from "react";
import { saveWriting } from "@/actions/lesson";
import { useT } from "../lang";

type Props = {
  lessonId: string;
  /** Position of the example in the source. */
  at: string;
  saved: string;
  starters: string[];
  /** Solution lines in the right order; `key` is their text, so equal lines are interchangeable. */
  steps: { key: string; node: React.ReactNode }[];
  /** Mixed order for the ordering task; empty when the solution does not suit it. */
  mixed: number[];
  preview?: boolean;
};

/** Write your own solution, put the model solution in order, then read it line by line. */
export function Solver({ lessonId, at, saved, starters, steps, mixed, preview }: Props) {
  const { t } = useT();
  const [text, setText] = useState(saved);
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const [shown, setShown] = useState(0);
  const [order, setOrder] = useState<number[] | null>(null);
  const [checked, setChecked] = useState(false);
  const right = (place: number) => order !== null && steps[order[place]].key === steps[place].key;
  const move = (from: number, to: number) => {
    const next = [...order!];
    [next[from], next[to]] = [next[to], next[from]];
    setOrder(next);
    setChecked(false);
  };
  return (
    <div className="mt-5 space-y-4 border-t border-line pt-5">
      <form onSubmit={(e) => { e.preventDefault(); start(async () => setMessage(await saveWriting(lessonId, at, text).catch(() => ({ error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") })))); }}>
        <label className="block">
          <span className="label">{t("Trình bày lời giải bằng tiếng Anh", "Write your solution in English")}</span>
          <textarea className="field" lang="en" rows={5} maxLength={5000} value={text} onChange={(e) => { setText(e.target.value); setMessage({}); }} />
        </label>
        {starters.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t("Mẫu câu gợi ý", "Sentence starters")}>
            {starters.map((s) => <button key={s} type="button" lang="en" className="rounded-md bg-mist px-2.5 py-1.5 text-left text-sm hover:bg-gold-soft" onClick={() => setText(text ? `${text.trimEnd()}\n${s} ` : `${s} `)}>{s}</button>)}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button className="btn btn-sm" disabled={pending || preview || text === saved && !text}>{pending ? t("Đang lưu…", "Saving…") : t("Lưu bài viết", "Save my solution")}</button>
          <span role="status" className={`text-sm font-semibold ${message.error ? "text-wrong" : "text-[var(--color-right)]"}`}>{message.error ?? message.ok}</span>
        </div>
      </form>
      {order === null ? (
        <>
          {shown > 0 && <div className="space-y-2 rounded-lg bg-mist p-4">{steps.slice(0, shown).map((s, i) => <div key={i}>{s.node}</div>)}</div>}
          <div className="flex flex-wrap gap-2">
            {shown < steps.length && <button type="button" className="btn btn-line btn-sm" onClick={() => setShown(shown + 1)}>{shown ? t("Dòng tiếp theo", "Next line") : t("Xem lời giải từng bước", "Reveal the solution step by step")}</button>}
            {shown > 0 && shown < steps.length && <button type="button" className="btn btn-line btn-sm" onClick={() => setShown(steps.length)}>{t("Xem hết", "Show all")}</button>}
            {shown === 0 && mixed.length > 0 && <button type="button" className="btn btn-line btn-sm" onClick={() => { setOrder(mixed); setChecked(false); }}>{t("Sắp xếp lời giải", "Put the solution in order")}</button>}
          </div>
        </>
      ) : (
        <div>
          <p className="label">{t("Đưa các dòng về đúng thứ tự", "Move the lines into the right order")}</p>
          <ol className="space-y-2">
            {order.map((n, i) => (
              <li key={n} className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${checked ? (right(i) ? "border-[var(--color-right)]" : "border-wrong") : "border-line"}`}>
                <span className="flex shrink-0 flex-col">
                  <button type="button" className="px-2 text-lg leading-tight disabled:opacity-30" disabled={i === 0} aria-label={t(`Đưa dòng ${i + 1} lên`, `Move line ${i + 1} up`)} onClick={() => move(i, i - 1)}>↑</button>
                  <button type="button" className="px-2 text-lg leading-tight disabled:opacity-30" disabled={i === order.length - 1} aria-label={t(`Đưa dòng ${i + 1} xuống`, `Move line ${i + 1} down`)} onClick={() => move(i, i + 1)}>↓</button>
                </span>
                <div className="min-w-0 flex-1">{steps[n].node}</div>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-sm" onClick={() => setChecked(true)}>{t("Kiểm tra thứ tự", "Check the order")}</button>
            <button type="button" className="btn btn-line btn-sm" onClick={() => { setOrder(null); setShown(steps.length); }}>{t("Xem lời giải", "Show the solution")}</button>
            <span role="status" className="text-sm font-semibold">
              {checked && (order.every((_, i) => right(i)) ? <span className="text-[var(--color-right)]">{t("Đúng thứ tự!", "That is the right order!")}</span> : t(`${order.filter((_, i) => right(i)).length}/${order.length} dòng đúng chỗ. Dòng viền đỏ cần đổi chỗ.`, `${order.filter((_, i) => right(i)).length} of ${order.length} lines are in place. Move the ones outlined in red.`))}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
