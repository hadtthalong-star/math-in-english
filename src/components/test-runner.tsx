"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveAnswer, submitTest } from "@/actions/learn";
import type { Question } from "@/lib/types";
import { AnswerInput } from "./answer-input";
import { useT } from "./lang";
import { Prompt } from "./prompt";

type Props = {
  attemptId: string;
  questions: Question[];
  urls: Record<string, string>;
  saved: Record<string, string>;
  /** Milliseconds left by the server's clock, so a wrong device clock does no harm. */
  remaining: number;
};

export function TestRunner({ attemptId, questions, urls, saved, remaining }: Props) {
  const { t } = useT();
  const [answers, setAnswers] = useState(saved);
  const [left, setLeft] = useState(remaining);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [vi, setVi] = useState(false);
  const unsaved = useRef(new Map<string, string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const finished = useRef(false);

  /** Sends every unsaved answer, one batch at a time; false if any failed. */
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    chain.current = chain.current.then(async () => {
      let good = true;
      for (const [q, value] of [...unsaved.current]) {
        setStatus("saving");
        const error = await saveAnswer(attemptId, q, value).then((r) => r.error, () => "network");
        if (error) good = false;
        else if (unsaved.current.get(q) === value) unsaved.current.delete(q);
      }
      setStatus((s) => (good ? (s === "idle" ? s : "saved") : "error"));
      return good;
    });
    return chain.current;
  }, [attemptId]);

  const submit = useCallback(
    async (timeUp: boolean) => {
      if (finished.current) return;
      finished.current = true;
      setSubmitting(true);
      setMessage("");
      const good = await flush();
      const error = good || timeUp ? await submitTest(attemptId).then((r) => r.error, () => "network") : "network";
      if (error) {
        finished.current = false;
        setSubmitting(false);
        setMessage(
          error === "network"
            ? t("Chưa nộp được vì mất kết nối. Câu trả lời đã lưu vẫn còn; hãy thử lại.", "Not submitted: the connection was lost. Saved answers are safe; try again.")
            : error,
        );
      }
    },
    [attemptId, flush, t],
  );

  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);
  useEffect(() => {
    const end = performance.now() + remaining;
    const id = setInterval(() => {
      const ms = end - performance.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) {
        clearInterval(id);
        void submitRef.current(true);
      }
    }, 500);
    return () => clearInterval(id);
  }, [remaining]);

  const answer = (q: string, value: string, wait: number) => {
    setAnswers((a) => ({ ...a, [q]: value }));
    unsaved.current.set(q, value);
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, wait);
  };

  const count = questions.filter((q) => answers[q.id]?.trim()).length;
  const seconds = Math.ceil(left / 1000);
  const statusText = {
    idle: "",
    saving: t("Đang lưu…", "Saving…"),
    saved: t("Đã lưu", "Saved"),
    error: t("Chưa lưu được", "Not saved"),
  }[status];

  return (
    <div>
      <div className="sticky top-0 z-10 mb-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 rounded-xl bg-navy px-5 py-3 text-white">
        <span role="timer" className={`text-2xl font-extrabold tabular-nums ${seconds <= 60 ? "text-gold" : ""}`}>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
        <span className="text-sm">{t(`Đã trả lời ${count}/${questions.length}`, `${count} of ${questions.length} answered`)}</span>
        <span role="status" className="min-w-24 text-right text-sm font-semibold">
          {statusText}{" "}
          {status === "error" && <button type="button" className="underline" onClick={() => void flush()}>{t("Lưu lại", "Retry")}</button>}
        </span>
      </div>
      {questions.some((q) => q.prompt_vi) && (
        <button type="button" aria-pressed={vi} className="btn btn-line btn-sm mb-4" onClick={() => setVi(!vi)}>
          {vi ? t("Ẩn đề tiếng Việt", "Hide Vietnamese") : t("Hiện đề tiếng Việt", "Show Vietnamese")}
        </button>
      )}
      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset className="card" disabled={submitting || left <= 0}>
              <legend className="float-left mr-3 font-extrabold">{i + 1}.</legend>
              <div id={`p-${q.id}`}>
                <Prompt lang="en" text={q.prompt_en} urls={urls} source={!!q.source_label} />
                {vi && q.prompt_vi && <div className="mt-2 text-navy-soft"><Prompt lang="vi" text={q.prompt_vi} urls={urls} /></div>}
              </div>
              <AnswerInput
                question={q}
                value={answers[q.id] ?? ""}
                describedBy={`p-${q.id}`}
                onChange={(value, typed) => answer(q.id, value, typed ? 700 : 0)}
                onBlur={() => unsaved.current.size && void flush()}
              />
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="btn btn-gold"
          disabled={submitting}
          onClick={() => {
            const missing = questions.length - count;
            if (left > 0 && missing > 0 && !window.confirm(t(`Còn ${missing} câu chưa trả lời. Vẫn nộp bài?`, `${missing} questions have no answer. Submit anyway?`))) return;
            void submit(left <= 0);
          }}
        >
          {submitting ? t("Đang nộp…", "Submitting…") : t("Nộp bài", "Submit test")}
        </button>
        <p role="alert" className="font-semibold text-wrong">{message}</p>
      </div>
    </div>
  );
}
