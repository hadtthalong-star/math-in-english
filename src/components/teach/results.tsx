import type { SheetQuestion } from "@/lib/teach/slides";
import { answerText } from "@/lib/teach/slides";
import type { T } from "@/lib/lang";
import { MathInline } from "../math-text";
import { Badge } from "../ui";
import { Rich } from "./rich";

export type Shown = Pick<SheetQuestion, "type" | "prompt" | "options" | "unit" | "prompt_vi" | "options_vi">;
export type Marked = { response: string; correct: boolean | null; answer: string; explanation: string };

/** Question in English, with the Vietnamese under it on a bilingual sheet. The pictures are shown once. */
export const Prompt = ({ q, urls }: { q: Pick<Shown, "prompt" | "prompt_vi">; urls: Record<string, string> }) => (
  <>
    <div lang="en"><Rich text={q.prompt} urls={urls} /></div>
    {q.prompt_vi && <div lang="vi" className="mt-2 text-navy-soft"><Rich text={q.prompt_vi} /></div>}
  </>
);

/** Marked worksheet, for the student who handed it in and for the teacher. */
export function Results({ questions, results, urls, t }: { questions: Shown[]; results: Marked[]; urls: Record<string, string>; t: T }) {
  return (
    <ol className="space-y-4">
      {questions.map((q, i) => {
        const r = results[i];
        const right = answerText({ ...q, answer: r.answer });
        return (
          <li key={i} className="card">
            <p className="mb-2 flex items-center gap-3 font-bold">{t("Câu", "Question")} {i + 1}{r.correct === null ? <Badge>{t("Giáo viên đọc", "Read by the teacher")}</Badge> : r.correct ? <Badge tone="right">{t("Đúng", "Correct")}</Badge> : <Badge tone="wrong">{t("Chưa đúng", "Not right")}</Badge>}</p>
            <Prompt q={q} urls={urls} />
            <p className="mt-3 whitespace-pre-line"><span className="font-semibold">{t("Trả lời", "Answer")}: </span>{r.response ? (q.type === "open" || q.type === "numeric" || q.type === "text" ? r.response : <MathInline text={answerText({ ...q, answer: r.response })} />) : <span className="text-navy-soft">{t("Bỏ trống", "Left empty")}</span>}</p>
            {right && r.correct !== true && <p className="mt-1" lang="en"><span className="font-semibold">{q.type === "open" ? t("Đáp án mẫu", "Model answer") : t("Đáp án", "Right answer")}: </span><MathInline text={right} /></p>}
            {r.explanation && r.explanation !== right && <div lang="en" className="mt-2 rounded-lg bg-mist p-3 text-sm"><Rich text={r.explanation} urls={urls} /></div>}
          </li>
        );
      })}
    </ol>
  );
}
