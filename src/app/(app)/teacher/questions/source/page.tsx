import Link from "next/link";
import { addFromSource } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { QuestionFilter } from "@/components/bank-filter";
import { CheckAll } from "@/components/check-all";
import { MathInline } from "@/components/math-text";
import { Prompt } from "@/components/prompt";
import { Badge, Empty, Page, pickGrade } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths } from "@/lib/teach/plan";
import { loadSource, scopes } from "@/lib/teach/test-bank";
import { SKILL, SKILLS, typeName } from "@/lib/tests";

export default async function FromSource({ searchParams }: PageProps<"/teacher/questions/source">) {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const query = await searchParams;
  const supabase = await db();
  const scope = await scopes(supabase, lang);
  const grade = pickGrade(query.grade, null);
  const topic = scope.topics.find((x) => x.id === query.topic && x.grade === grade)?.id ?? "";
  const lesson = scope.lessons.find((x) => x.id === query.lesson && x.topic === topic)?.id ?? "";
  const source = lesson ? await loadSource(supabase, lesson, t) : null;
  const urls = source ? await assetUrls(supabase, imagePaths(source.items.map((q) => q.prompt))) : {};
  return (
    <Page title={t("Lấy câu hỏi từ học liệu gốc", "Take questions from the originals")} intro={t("Câu hỏi và đáp án giữ nguyên bản gốc, không dùng AI. Chỉ lấy được từ học liệu đã duyệt và xuất bản.", "Questions and answers stay as in the original; no AI is used. Only approved and published material is available.")} action={<Link className="btn btn-line" href={`/teacher/questions?grade=${grade}`}>{t("Về ngân hàng câu hỏi", "Back to the bank")}</Link>}>
      <QuestionFilter key={`${grade}${topic}${lesson}`} only scope={scope} value={{ grade, topic, lesson, skill: "", type: "", q: "" }} />
      {!lesson ? <Empty>{t("Chọn lớp, chương và bài.", "Choose a grade, a chapter and a lesson.")}</Empty>
        : !source?.items.length ? <Empty>{t("Bài này chưa có học liệu nào được xuất bản để lấy câu hỏi. ", "This lesson has no published material to take questions from. ")}<Link className="link" href="/teacher/materials">{t("Mở Học liệu để duyệt", "Open Materials to review it")}</Link></Empty>
        : (
          <ActionForm action={addFromSource.bind(null, lesson)} submit={t("Thêm câu đã chọn vào ngân hàng", "Add the chosen questions")} className="space-y-8">
            {source.waiting && <p className="rounded-lg bg-gold-soft px-4 py-3">{t("Đáp án của chương này chưa được duyệt hết, nên một số câu chưa có đáp án.", "The answer key of this chapter is not fully approved, so some questions have no answer yet.")}</p>}
            {SKILLS.map((s) => {
              const own = source.items.filter((q) => q.skill === s);
              return own.length > 0 && (
                <CheckAll key={s} title={t(...SKILL[s])} label={t("Chọn cả nhóm", "Choose all")}>
                  <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                    {own.map((q) => (
                      <li key={`${q.section_id}|${q.key}`}>
                        <label className="flex items-start gap-3 px-4 py-4 sm:px-5">
                          <input type="checkbox" className="mt-1 size-5 shrink-0 accent-navy" name="pick" value={`${q.section_id}|${q.key}`} disabled={q.have} />
                          <span className="block min-w-0 flex-1">
                            <Prompt lang="en" text={q.prompt} urls={urls} source />
                            {q.options.length > 0 && <span lang="en" className="mt-1 block text-sm">{q.options.map((o, i) => <span key={i} className={`mr-4 inline-block ${String(i) === q.answer ? "font-bold" : "text-navy-soft"}`}>{"ABCDEF"[i]}. <MathInline text={o} /></span>)}</span>}
                            {q.type !== "mcq" && <span lang="en" className="mt-1 block text-sm wrap-anywhere whitespace-pre-line">{q.answer ? <><strong>{t("Đáp án", "Answer")}:</strong> <MathInline text={q.answer.length > 400 ? shorten(q.answer) : q.answer} /> {q.unit}</> : <span className="text-wrong">{t("Bản gốc không có đáp án", "The original has no answer")}</span>}</span>}
                            <span className="mt-2 flex flex-wrap gap-1.5"><Badge>{typeName(q.type, t)}</Badge><Badge>{q.label}</Badge>{q.have && <Badge tone="right">{t("Đã có trong ngân hàng", "Already in the bank")}</Badge>}{q.seen && <Badge tone="wrong">{t("Học sinh có thể đã xem đáp án trong bài học", "Students may have seen the answer in the lesson")}</Badge>}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </CheckAll>
              );
            })}
          </ActionForm>
        )}
    </Page>
  );
}
/** Whole lines only, so that no formula is cut. */
const shorten = (s: string) => { const out: string[] = []; for (const l of s.split("\n")) { if (out.length && out.join("\n").length + l.length > 400) return `${out.join("\n")}\n…`; out.push(l); } return s; };
