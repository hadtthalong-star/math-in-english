"use client";

import { useState, useTransition } from "react";
import { submitLessonTest } from "@/actions/lesson";
import type { Item } from "@/lib/lesson/steps";
import { AnswerInput } from "../answer-input";
import { useT } from "../lang";

/** Answers wait on this device until handed in, so a refresh loses nothing. */
export function LessonTest({ attemptId, lessonId, questions }: { attemptId: string; lessonId: string; questions: { item: Item; node: React.ReactNode }[] }) {
  const { t } = useT();
  const store = `lesson-test-${attemptId}`;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [loaded, setLoaded] = useState(false);
  const load = (el: HTMLElement | null) => {
    if (!el || loaded) return;
    setLoaded(true);
    try { setAnswers(JSON.parse(localStorage.getItem(store) ?? "{}")); } catch { /* storage may be blocked */ }
  };
  const count = questions.filter((q) => answers[q.item.id]?.trim()).length;
  const set = (id: string, value: string) => {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* storage may be blocked */ }
  };
  return (
    <form
      ref={load}
      onSubmit={(e) => {
        e.preventDefault();
        const missing = questions.length - count;
        if (missing && !window.confirm(t(`Còn ${missing} câu chưa trả lời. Vẫn nộp bài?`, `${missing} questions have no answer. Submit anyway?`))) return;
        start(async () => {
          const r = await submitLessonTest(attemptId, lessonId, answers).catch((x) => {
            if (x && typeof x === "object" && "digest" in x) throw x;
            return { error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") };
          });
          if (r?.error) setError(r.error);
        });
      }}
    >
      <ol className="space-y-4">
        {questions.map(({ item, node }, i) => (
          <li key={item.id}>
            <fieldset className="card" disabled={pending || !loaded}>
              <legend className="float-left mr-3 font-extrabold">{i + 1}.</legend>
              <div id={`p-${item.id}`}>{node}</div>
              <AnswerInput question={item} value={answers[item.id] ?? ""} describedBy={`p-${item.id}`} onChange={(v) => set(item.id, v)} />
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button className="btn btn-gold" disabled={pending || !loaded}>{pending ? t("Đang nộp…", "Submitting…") : t("Nộp bài", "Submit test")}</button>
        <span className="text-sm">{t(`Đã trả lời ${count}/${questions.length}`, `${count} of ${questions.length} answered`)}</span>
        <p role="alert" className="font-semibold text-wrong">{error}</p>
      </div>
    </form>
  );
}
