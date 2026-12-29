import { notFound } from "next/navigation";
import { submitProject } from "@/actions/learn";
import { ActionForm } from "@/components/action-form";
import { Bilingual } from "@/components/bilingual";
import { FilePicker } from "@/components/file-picker";
import { MathText } from "@/components/math-text";
import { PlanView } from "@/components/teach/rich";
import { SubmissionView } from "@/components/submission-view";
import { Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, viTitle } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths, type PlanPart } from "@/lib/teach/plan";
import { criterionName, rubricTotal, type Criterion } from "@/lib/types";

export default async function Project({ params }: PageProps<"/projects/[id]">) {
  const user = await requireUser("student");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: project } = await supabase.from("projects").select("*, submissions(*)").eq("id", id).maybeSingle();
  if (!project) notFound();
  const work = project.submissions[0];
  const rubric: Criterion[] = project.rubric;
  const parts = (project.parts as Omit<PlanPart, "group">[]).map((p): PlanPart => ({ ...p, group: "" }));
  const urls = await assetUrls(supabase, imagePaths(parts));
  const team = project.team ? (must(await supabase.rpc("my_team", { p_project: id })) as { group_name: string; student_id: string; full_name: string }[]) : [];
  return (
    <Page title={project.title_en} intro={[viTitle(project), project.due_at && `${t("Hạn nộp", "Due")} ${fmtDate(project.due_at, lang)}`].filter(Boolean).join(". ") || undefined}>
      {parts.length > 0 && <div className="mb-9"><PlanView parts={parts} urls={urls} empty="" contents={t("Nội dung dự án", "In this project")} />{project.source_label && <p className="mt-3 text-sm text-navy-soft">{t("Nguồn", "Source")}: {project.source_label}</p>}</div>}
      {(project.brief_en || project.brief_vi) && <article className="card mb-9">
        <Bilingual en={<MathText lang="en" text={project.brief_en} />} vi={<MathText lang="vi" text={project.brief_vi} />} />
      </article>}
      <div className="grid items-start gap-x-8 lg:grid-cols-[1.4fr_1fr]">
        <Section title={project.team ? t("Bài làm của nhóm", "Your group's work") : t("Bài làm của em", "Your work")}>
          {team.length > 0 && <p className="mb-3"><strong>{team[0].group_name}</strong>: {team.map((m) => m.full_name).join(", ")}</p>}
          {project.team && !team.length ? <Empty>{t("Em chưa có nhóm. Hãy hỏi thầy cô để được xếp nhóm rồi nộp bài.", "You are not in a group yet. Ask your teacher to add you, then hand in here.")}</Empty> : <div className="card">
            {work?.graded_at ? <SubmissionView work={work} /> : (
              <>
                {work && <p className="mb-4 font-semibold">{t("Đã nộp lúc", "Submitted")} {fmtDate(work.submitted_at, lang)}. {project.team && work.student_id !== user.id && `${t("Người nộp", "Sent by")}: ${team.find((m) => m.student_id === work.student_id)?.full_name ?? "–"}. `}{t("Em có thể sửa cho đến khi được chấm.", "You can change it until it is graded.")}</p>}
                <ActionForm key={work?.submitted_at} action={submitProject} submit={work ? t("Nộp lại", "Submit again") : t("Nộp bài", "Submit")} buttonClass="btn btn-gold">
                  <input type="hidden" name="project" value={id} />
                  {project.team && <p className="text-sm text-navy-soft">{t("Một bạn nộp thay cho cả nhóm; bạn khác nộp lại thì thay bản trước.", "One person hands in for the whole group; handing in again replaces the last version.")}</p>}
                  <Field label={t("Bài viết", "Write-up")}><textarea className="field min-h-44" name="content" maxLength={20000} defaultValue={work?.content} /></Field>
                  <Field label={t("Liên kết (slide, video, tài liệu)", "Link (slides, video, document)")}><input className="field" name="link" type="url" placeholder="https://" defaultValue={work?.link_url ?? ""} /></Field>
                  <FilePicker folder={`${id}/${user.id}`} current={work?.files ?? []} />
                </ActionForm>
              </>
            )}
          </div>}
        </Section>
        <Section title={work?.graded_at ? t(`Kết quả: ${work.score}/${rubricTotal(rubric)}`, `Result: ${work.score}/${rubricTotal(rubric)}`) : t("Tiêu chí chấm điểm", "How it is graded")}>
          <div className="card">
            <ul className="space-y-2">
              {rubric.map((c, i) => (
                <li key={i} className="flex justify-between gap-4">
                  <span>{criterionName(c, t)}</span>
                  <strong className="whitespace-nowrap tabular-nums">{work?.graded_at ? `${work.rubric_scores[i]}/${c.max}` : t(`${c.max} điểm`, `${c.max} points`)}</strong>
                </li>
              ))}
            </ul>
            {work?.feedback && <p className="mt-5 border-l-4 border-gold pl-4 whitespace-pre-wrap">{work.feedback}</p>}
          </div>
        </Section>
      </div>
    </Page>
  );
}
