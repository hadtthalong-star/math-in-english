"use client";

import { useState, useTransition } from "react";
import { submitTask } from "@/actions/zone";
import { AnswerInput } from "../answer-input";
import { useT } from "../lang";
import { optionTexts } from "@/lib/teach/slides";
import { Prompt, type Shown } from "./results";
import { useUnsaved } from "./plan-editor";

export function SheetForm({ id, questions, urls }: { id: string; questions: Shown[]; urls: Record<string, string> }) {
  const { t } = useT();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const left = questions.filter((_, i) => !answers[i]?.trim()).length;
  useUnsaved(!sent && Object.keys(answers).length > 0);
  const set = (i: number, v: string) => setAnswers((a) => ({ ...a, [i]: v }));
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (!window.confirm(left ? t(`Còn ${left} câu chưa trả lời. Em vẫn nộp bài?`, `${left} questions are empty. Hand in anyway?`) : t("Nộp bài? Em chỉ nộp được một lần.", "Hand in? You can do this once."))) return;
      setError("");
      start(async () => { try { const r = await submitTask(id, answers); if (r?.error) setError(r.error); else setSent(true); } catch { setError(t("Mất kết nối. Bài làm vẫn còn trên trang này, hãy thử nộp lại.", "Connection lost. Your answers are still here; try again.")); } });
    }}>
      <ol className="space-y-5">
        {questions.map((q, i) => (
          <li key={i} className="card" role="group" aria-labelledby={`q${i}`}>
            <p id={`q${i}`} className="mb-2 font-bold">{t("Câu", "Question")} {i + 1}</p>
            <Prompt q={q} urls={urls} />
            {q.type === "open" ? (
              <label className="mt-4 block"><span className="label">{t("Bài làm của em", "Your answer")}</span><textarea className="field" rows={4} maxLength={5000} value={answers[i] ?? ""} onChange={(e) => set(i, e.target.value)} /></label>
            ) : <AnswerInput question={{ ...q, options: optionTexts(q), id: `q${i}` }} value={answers[i] ?? ""} onChange={(v) => set(i, v)} />}
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-navy-soft">{t(`Đã trả lời ${questions.length - left}/${questions.length} câu.`, `${questions.length - left} of ${questions.length} answered.`)}</p>
      <button className="btn btn-gold mt-3" disabled={pending || left === questions.length}>{pending ? t("Đang nộp…", "Handing in…") : t("Nộp bài", "Hand in")}</button>
      <p role="status" className="mt-2 text-sm font-semibold text-wrong empty:hidden">{error}</p>
    </form>
  );
}
