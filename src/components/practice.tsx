"use client";

import { useState, useTransition } from "react";
import { checkPractice } from "@/actions/learn";
import type { Question } from "@/lib/types";
import { AnswerInput } from "./answer-input";
import { useT } from "./lang";
import { MathInline, MathText } from "./math-text";
import { Prompt } from "./prompt";

type Result = NonNullable<Awaited<ReturnType<typeof checkPractice>>["result"]>;

function PracticeCard({ q, number, solved, urls }: { q: Question; number: number; solved: boolean; urls: Record<string, string> }) {
  const { t } = useT();
  const [value, setValue] = useState("");
  const [vi, setVi] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const check = () =>
    start(async () => {
      const r = await checkPractice(q.id, value).catch(() => ({ error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again."), result: undefined }));
      setError(r.error ?? "");
      setResult(r.result ?? null);
    });
  const answer = result && (q.type === "mcq" ? q.options[Number(result.answer)] : q.type === "truefalse" ? (result.answer === "true" ? "True" : "False") : result.answer);
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (value.trim()) check(); }}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-extrabold">{t("Câu", "Question")} {number}{solved && !result && <span className="ml-2 text-sm font-semibold text-[var(--color-right)]">{t("Đã làm đúng", "Solved")}</span>}</h2>
        {q.prompt_vi && <button type="button" aria-pressed={vi} className="btn btn-line btn-sm" onClick={() => setVi(!vi)}>{vi ? t("Ẩn tiếng Việt", "Hide Vietnamese") : t("Tiếng Việt", "Vietnamese")}</button>}
      </div>
      <Prompt lang="en" text={q.prompt_en} urls={urls} source={Boolean(q.source_label)} />
      {vi && q.prompt_vi && <div className="mt-2 text-navy-soft"><MathText lang="vi" text={q.prompt_vi} /></div>}
      <fieldset disabled={pending || !!result}><AnswerInput question={q} value={value} onChange={setValue} /></fieldset>
      <div aria-live="polite">
        {result && (
          <div className="mt-4 rounded-lg bg-mist p-4">
            <p className={`font-bold ${result.correct ? "text-[var(--color-right)]" : "text-wrong"}`}>{result.correct ? t("Đúng rồi!", "Correct!") : t("Chưa đúng.", "Not correct.")}</p>
            {!result.correct && <p>{t("Đáp án", "Answer")}: <strong><MathInline text={answer ?? ""} /></strong></p>}
            <div className="mt-2"><MathText text={t(result.explanation_vi || result.explanation_en, result.explanation_en || result.explanation_vi)} /></div>
          </div>
        )}
        {error && <p className="mt-3 font-semibold text-wrong">{error}</p>}
      </div>
      {result ? (
        <button key="again" type="button" className="btn btn-line mt-4" onClick={() => { setResult(null); setValue(""); }}>{t("Làm lại", "Try again")}</button>
      ) : (
        <button key="check" className="btn mt-4" disabled={pending || !value.trim()}>{pending ? t("Đang kiểm tra…", "Checking…") : t("Kiểm tra", "Check")}</button>
      )}
    </form>
  );
}

export const PracticeList = ({ questions, solved, urls }: { questions: Question[]; solved: string[]; urls: Record<string, string> }) => (
  <div className="space-y-4">{questions.map((q, i) => <PracticeCard key={q.id} q={q} urls={urls} number={i + 1} solved={solved.includes(q.id)} />)}</div>
);
