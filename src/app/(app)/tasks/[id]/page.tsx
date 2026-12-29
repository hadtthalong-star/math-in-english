import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Results, type Marked, type Shown } from "@/components/teach/results";
import { Rich } from "@/components/teach/rich";
import { SheetForm } from "@/components/teach/sheet-form";
import { Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths } from "@/lib/teach/plan";

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const user = await requireUser("student");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: a } = await supabase.from("assignments").select("kind, title, note, lesson_id, step, content, due_at").eq("id", id).maybeSingle();
  if (!a) notFound();
  if (a.kind === "lesson") redirect(`/lessons/${a.lesson_id}${a.step ? `?step=${a.step}` : ""}`);
  const { data: w } = await supabase.from("assignment_work").select("results, score, max_score, feedback, submitted_at").eq("assignment_id", id).eq("student_id", user.id).maybeSingle();
  const { intro, questions } = a.content as { intro: string; questions: Shown[] };
  const urls = await assetUrls(supabase, imagePaths(a.content));
  return (
    <Page title={a.title} intro={a.due_at ? `${t("Hạn", "Due")} ${fmtDate(a.due_at, lang)}` : undefined} action={<Link className="btn btn-line" href="/tasks">{t("Các nhiệm vụ", "All tasks")}</Link>}>
      {a.note && <p className="mb-6 max-w-prose whitespace-pre-line">{a.note}</p>}
      {intro && <div className="mb-6 max-w-prose"><Rich text={intro} urls={urls} /></div>}
      {w ? (
        <>
          <div className="mb-6 rounded-xl bg-navy px-6 py-5 text-white">
            <p className="text-sm text-white/80">{t("Đã nộp", "Handed in")} {fmtDate(w.submitted_at, lang)}</p>
            {w.max_score > 0 && <p className="text-2xl font-extrabold">{t(`Đúng ${w.score}/${w.max_score} câu máy chấm`, `${w.score} of ${w.max_score} marked questions right`)}</p>}
            {w.feedback && <p className="mt-3 whitespace-pre-line"><strong className="text-gold">{t("Nhận xét của giáo viên", "Your teacher’s comment")}: </strong>{w.feedback}</p>}
          </div>
          <Results questions={questions} results={w.results as Marked[]} urls={urls} t={t} />
        </>
      ) : <SheetForm id={id} questions={questions} urls={urls} />}
    </Page>
  );
}
