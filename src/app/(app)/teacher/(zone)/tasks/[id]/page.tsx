import Link from "next/link";
import { notFound } from "next/navigation";
import { commentWork, removeTask, reopenWork } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { Results, type Marked, type Shown } from "@/components/teach/results";
import { Badge, Empty, Field, Page, Section, Stat } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { STEP_LABEL, type Step } from "@/lib/lesson/steps";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths } from "@/lib/teach/plan";

type Row = { student_id: string; full_name: string; done_at: string | null };
type Work = { student_id: string; results: Marked[]; score: number; max_score: number; feedback: string };

export default async function TaskPage({ params }: PageProps<"/teacher/tasks/[id]">) {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: a } = await supabase.from("assignments").select("id, kind, title, note, lesson_id, step, content, due_at, class:classes(id, name)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const cls = a.class as unknown as { id: string; name: string };
  const [rows, work, urls] = await Promise.all([
    supabase.rpc("task_report", { p_assignments: [id] }).then((r) => must(r) as Row[]),
    supabase.from("assignment_work").select("student_id, results, score, max_score, feedback").eq("assignment_id", id).then((r) => must(r) as Work[]),
    assetUrls(supabase, imagePaths(a.content)),
  ]);
  const by = new Map(work.map((w) => [w.student_id, w]));
  const done = rows.filter((r) => r.done_at);
  const late = (r: Row) => a.due_at && r.done_at && r.done_at > a.due_at;
  const questions = ((a.content as { questions: Shown[] } | null)?.questions ?? []);
  const wrong = questions.map((q, i) => ({ i, q, n: work.filter((w) => w.results[i]?.correct === false).length })).filter((x) => x.n).sort((x, y) => y.n - x.n).slice(0, 5);
  return (
    <Page title={a.title} intro={`${cls.name}. ${a.kind === "worksheet" ? t("Phiếu bài tập", "Worksheet") : a.step ? t(...STEP_LABEL[a.step as Step]) : t("Cả bài học", "The whole lesson")}${a.due_at ? `. ${t("Hạn", "Due")} ${fmtDate(a.due_at, lang)}` : ""}`}>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat value={`${done.length}/${rows.length}`} label={t("Học sinh đã hoàn thành", "Students finished")} />
        <Stat value={rows.filter(late).length} label={t("Hoàn thành sau hạn", "Finished late")} />
        {a.kind === "worksheet" && <Stat value={work.length && work[0].max_score ? `${(work.reduce((n, w) => n + w.score, 0) / work.length).toFixed(1)}/${work[0].max_score}` : "–"} label={t("Số câu đúng trung bình", "Average right answers")} />}
      </div>
      {a.note && <p className="mb-8 max-w-prose whitespace-pre-line">{a.note}</p>}
      {wrong.length > 0 && <Section title={t("Câu nhiều em làm sai", "Most often wrong")}><ul className="card space-y-1">{wrong.map((x) => <li key={x.i}>{t("Câu", "Question")} {x.i + 1}: {t(`${x.n} em chưa đúng`, `${x.n} not right`)}</li>)}</ul></Section>}
      <Section title={t("Học sinh", "Students")}>
        {rows.length ? (
          <ul className="space-y-3">
            {rows.map((r) => {
              const w = by.get(r.student_id);
              const line = (
                <span className="flex flex-wrap items-center gap-3">
                  <strong>{r.full_name}</strong>
                  {r.done_at ? <><Badge tone="right">{t("Hoàn thành", "Finished")}</Badge><span className="text-sm text-navy-soft">{fmtDate(r.done_at, lang)}</span></> : <Badge>{t("Chưa xong", "Not finished")}</Badge>}
                  {late(r) && <Badge tone="gold">{t("Muộn", "Late")}</Badge>}
                  {w && w.max_score > 0 && <span className="font-semibold tabular-nums">{w.score}/{w.max_score}</span>}
                  {w && !w.feedback && w.results.some((x) => x.correct === null && x.response) && <Badge tone="gold">{t("Cần đọc câu tự luận", "Open answers to read")}</Badge>}
                </span>
              );
              return (
                <li key={r.student_id} className="card py-4">
                  {!w ? <div className="flex flex-wrap items-center justify-between gap-2">{line}<Link className="link text-sm" href={`/teacher/students/${r.student_id}`}>{t("Hồ sơ học tập", "Learning record")}</Link></div> : (
                    <details>
                      <summary>{line}</summary>
                      <div className="mt-4 space-y-5">
                        <Results questions={questions} results={w.results} urls={urls} t={t} />
                        <ActionForm action={async (data) => { "use server"; return commentWork(id, r.student_id, data); }} submit={t("Gửi nhận xét", "Send comment")}>
                          <Field label={t("Nhận xét cho học sinh", "Comment for the student")}><textarea className="field" name="feedback" rows={3} maxLength={2000} defaultValue={w.feedback} /></Field>
                        </ActionForm>
                        <ActionForm className="" submit={t("Cho làm lại", "Let the student redo it")} buttonClass="btn btn-line btn-sm" confirm={t("Cho làm lại? Bài đã nộp và nhận xét của lần này sẽ bị xóa.", "Reopen? This submission and its comment will be deleted.")} action={async () => { "use server"; return reopenWork(id, r.student_id); }} />
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <Empty>{t("Lớp chưa có học sinh.", "The class has no students yet.")}</Empty>}
      </Section>
      <div className="flex flex-wrap items-start gap-3">
        <Link className="btn btn-line" href={`/teacher/classes/${cls.id}`}>{t("Về trang lớp", "Back to the class")}</Link>
        <ActionForm className="" submit={t("Xóa nhiệm vụ", "Delete task")} buttonClass="btn btn-danger" confirm={t("Xóa nhiệm vụ này? Bài phiếu học sinh đã nộp cho nhiệm vụ cũng bị xóa.", "Delete this task? Worksheets handed in for it are deleted too.")} action={async () => { "use server"; return removeTask(id); }} />
      </div>
    </Page>
  );
}
