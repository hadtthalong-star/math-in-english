import Link from "next/link";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { MISTAKES, STEP_LABEL, type Item } from "@/lib/lesson/steps";
import { outOfTen } from "@/lib/types";
import { MathInline, MathText } from "../math-text";
import { answerText } from "./answer-text";

type Row = { item: string; response: string; correct: boolean; mistake: string | null; note: string | null; answer: string; explanation_en: string; explanation_vi: string };
export type AttemptRow = { id: string; item_ids: string[]; results: Row[] | null; score: number | null; max_score: number; submitted_at: string | null };

export async function TestResult({ attempt, questions, lessonId }: { attempt: AttemptRow; questions: { item: Item; node: React.ReactNode }[]; lessonId: string }) {
  const { t, lang } = await getT();
  const weak = [...new Set(questions.filter((q) => !attempt.results?.find((r) => r.item === q.item.id)?.correct).map((q) => q.item.step))];
  return (
    <>
      <div className="card mb-6">
        <p className="text-3xl font-extrabold">{outOfTen(attempt.score!, attempt.max_score)}/10</p>
        <p className="text-navy-soft">{t(`Đúng ${attempt.score}/${attempt.max_score} câu`, `${attempt.score} of ${attempt.max_score} correct`)}, {fmtDate(attempt.submitted_at, lang)}</p>
        {weak.length > 0 && <p className="mt-3">{t("Nên ôn lại", "Review")}: {weak.map((s, i) => <span key={s}>{i > 0 && ", "}<Link className="link" href={`/lessons/${lessonId}?step=${s}`}>{t(...STEP_LABEL[s])}</Link></span>)}</p>}
        <Link className="btn btn-line mt-4" href={`/lessons/${lessonId}?step=test`}>{t("Các lần đã làm và làm lại", "All attempts and try again")}</Link>
      </div>
      <ol className="space-y-4">
        {questions.map(({ item, node }, i) => {
          const r = attempt.results?.find((x) => x.item === item.id);
          return r && (
            <li key={item.id} className="card">
              <div className="mb-2 flex justify-between gap-3"><strong>{t("Câu", "Question")} {i + 1}</strong><strong className={r.correct ? "text-[var(--color-right)]" : "text-wrong"}>{r.correct ? t("Đúng", "Correct") : t("Chưa đúng", "Not correct")}</strong></div>
              {node}
              <div className="mt-4 space-y-1.5 rounded-lg bg-mist p-4">
                <p>{t("Em trả lời", "Your answer")}: <MathInline text={r.response ? answerText(item, r.response) : t("bỏ trống", "left blank")} /></p>
                {!r.correct && <p>{t("Đáp án", "Answer")}: <strong><MathInline text={answerText(item, r.answer)} /></strong></p>}
                {r.mistake && MISTAKES[r.mistake] && <p>{t(...MISTAKES[r.mistake])}</p>}
                {r.note && <p>{t("Phương án em chọn", "The option you chose")}: <MathInline text={r.note} /></p>}
                {(r.explanation_en || r.explanation_vi) && <MathText text={t(r.explanation_vi || r.explanation_en, r.explanation_en || r.explanation_vi)} />}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
