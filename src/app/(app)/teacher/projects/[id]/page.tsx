import Link from "next/link";
import { notFound } from "next/navigation";
import { copyProject, gradeSubmission, saveGroups, saveProject } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { MathArea, RubricEditor } from "@/components/editors";
import { AudienceSelect, Check, CopyFor, DeleteButton, GradeSelect, MathHelp, Titles } from "@/components/form-bits";
import { MathText } from "@/components/math-text";
import { GroupEditor, type Group } from "@/components/group-editor";
import { PlanEditor } from "@/components/teach/plan-editor";
import { PlanView } from "@/components/teach/rich";
import { SubmissionView } from "@/components/submission-view";
import { Badge, Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, title, toLocalInput } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths, type PlanPart } from "@/lib/teach/plan";
import { groupSize, projectTemplate } from "@/lib/teach/project";
import { criterionName, rubricTotal, type Criterion, type WorkFile } from "@/lib/types";

type Work = { id: string; content: string; link_url: string | null; files: WorkFile[]; group_id: string | null; submitted_at: string; graded_at: string | null; score: number | null; rubric_scores: number[] | null; feedback: string | null; student: { full_name: string } };

export default async function ProjectEditor({ params }: PageProps<"/teacher/projects/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const isNew = id === "new";
  const supabase = await db();
  const { data: project } = isNew ? { data: null } : await supabase.from("projects").select("*").eq("id", id).maybeSingle();
  if (!isNew && !project) notFound();
  const editable = isNew || user.role === "admin" || project.created_by === user.id;
  const classes = must(await supabase.from("classes").select("id, name").order("name"));
  const work = (isNew ? [] : must(await supabase.from("submissions").select("*, student:profiles!student_id(full_name)").eq("project_id", id).order("graded_at", { nullsFirst: true }).order("submitted_at"))) as Work[];
  const parts: PlanPart[] = project ? (project.parts as Omit<PlanPart, "group">[]).map((p) => ({ ...p, group: "" })) : [];
  const urls = await assetUrls(supabase, imagePaths(parts));
  const groups = (project?.team ? must(await supabase.from("project_groups").select("id, name, project_members(student_id, student:profiles!student_id(full_name))").eq("project_id", id).order("position")) : []) as unknown as { id: string; name: string; project_members: { student_id: string; student: { full_name: string } | null }[] }[];
  const roster = (project?.team && editable ? must(await supabase.from("enrollments").select("student_id, student:profiles!student_id(full_name)").eq("class_id", project.class_id)) : []) as unknown as { student_id: string; student: { full_name: string } | null }[];
  // Someone may have left the class since the groups were made.
  const students = [...new Map([...roster, ...groups.flatMap((g) => g.project_members)].map((s) => [s.student_id, s.student?.full_name || "?"]))].map(([sid, name]) => ({ id: sid, name })).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  const size = groupSize(parts);
  const rubric: Criterion[] = project?.rubric ?? [
    { en: "Mathematical accuracy", vi: "Độ chính xác toán học", max: 4 },
    { en: "Use of English", vi: "Sử dụng tiếng Anh", max: 3 },
    { en: "Presentation", vi: "Trình bày", max: 3 },
  ];
  return (
    <Page title={isNew ? t("Tạo dự án", "Create a project") : title(project, lang)} action={<Link className="btn btn-line" href="/teacher/projects">{t("Về danh sách", "Back to all projects")}</Link>}>
      {!isNew && (
        <Section title={t(`Bài nộp (${work.length})`, `Submissions (${work.length})`)}>
          {work.length ? (
            <ul className="space-y-4">
              {work.map((s) => (
                <li key={s.id} id={`s-${s.id}`} className="card grid scroll-mt-4 gap-6 lg:grid-cols-[1.4fr_1fr]">
                  <div>
                    <h3 className="font-bold">{s.group_id ? groups.find((g) => g.id === s.group_id)?.name : s.student.full_name}</h3>
                    {s.group_id && <p className="text-sm">{groups.find((g) => g.id === s.group_id)?.project_members.map((m) => m.student?.full_name).join(", ")}</p>}
                    <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-navy-soft">
                      {fmtDate(s.submitted_at, lang)}{s.group_id && ` (${t("người nộp", "sent by")} ${s.student.full_name})`}
                      {project.due_at && s.submitted_at > project.due_at && <Badge tone="wrong">{t("Nộp muộn", "Late")}</Badge>}
                      {s.graded_at && <Badge tone="right">{t("Đã chấm", "Graded")} {s.score}/{rubricTotal(rubric)}</Badge>}
                    </p>
                    <SubmissionView work={s} />
                  </div>
                  <ActionForm
                    action={async (data: FormData) => {
                      "use server";
                      return gradeSubmission(s.id, data);
                    }}
                    submit={s.graded_at ? t("Cập nhật điểm", "Update grade") : t("Lưu điểm", "Save grade")}
                  >
                    {rubric.map((c, i) => (
                      <label key={i} className="flex items-center justify-between gap-3 text-sm">
                        <span>{criterionName(c, t)} (0–{c.max})</span>
                        <input className="field w-24 py-2" type="number" name="score" min={0} max={c.max} step={0.25} required defaultValue={s.rubric_scores?.[i]} />
                      </label>
                    ))}
                    <Field label={t("Nhận xét", "Feedback")}><textarea className="field" name="feedback" rows={3} maxLength={5000} defaultValue={s.feedback ?? ""} /></Field>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : <Empty>{t("Chưa có bài nào được nộp.", "No students have submitted work yet.")}</Empty>}
        </Section>
      )}
      {project?.team && editable && (
        <Section title={t(`Nhóm (${groups.length})`, `Groups (${groups.length})`)}>
          <div className="card">
            {students.length ? (
              <ActionForm action={saveGroups.bind(null, id)} submit={t("Lưu nhóm", "Save groups")}>
                {size && <p className="text-sm text-navy-soft">{t(`Tài liệu gốc gợi ý ${size[0] === size[1] ? size[0] : `${size[0]}–${size[1]}`} học sinh mỗi nhóm.`, `The original suggests ${size[0] === size[1] ? size[0] : `${size[0]}–${size[1]}`} students per group.`)}</p>}
                <GroupEditor key={groups.map((g) => g.id + g.project_members.length).join()} students={students} size={size ? Math.round((size[0] + size[1]) / 2) : 4} initial={groups.map((g): Group => { const w = work.find((x) => x.group_id === g.id); return { id: g.id, name: g.name, members: g.project_members.map((m) => m.student_id), sent: Boolean(w), graded: Boolean(w?.graded_at) }; })} />
              </ActionForm>
            ) : <p className="text-navy-soft">{t("Lớp này chưa có học sinh.", "This class has no students yet.")}</p>}
          </div>
        </Section>
      )}
      <Section title={editable ? t("Thiết lập", "Settings") : t("Đề bài", "Brief")}>
        <div className="card">
          {editable ? (
            <>
              <ActionForm action={saveProject} submit={t("Lưu dự án", "Save project")} className="space-y-5">
                <input type="hidden" name="id" value={isNew ? "" : id} />
                <Titles row={project} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <GradeSelect value={project?.grade} />
                  <AudienceSelect classes={classes} value={project?.class_id} />
                  <Field label={t("Hạn nộp (giờ Việt Nam)", "Due (Vietnam time)")}><input className="field" type="datetime-local" name="due_at" defaultValue={toLocalInput(project?.due_at)} /></Field>
                </div>
                <Check name="team" label={t("Làm theo nhóm (cần chọn một lớp; chia nhóm sau khi lưu)", "Group work (needs one class; make the groups after saving)")} checked={project?.team} />
                <div>
                  <h3 className="label">{t("Nội dung dự án", "Project content")}</h3>
                  {project?.source_label && <p className="mb-3 text-sm text-navy-soft">{t(`Lấy từ bản gốc: ${project.source_label}. Sửa ở đây không làm đổi học liệu gốc.`, `From the original: ${project.source_label}. Editing here does not change the original.`)}</p>}
                  <PlanEditor initial={parts.length ? parts : projectTemplate()} urls={urls} />
                </div>
                <details className="rounded-lg border border-line p-4" open={Boolean(project?.brief_en || project?.brief_vi)}>
                <summary className="cursor-pointer font-semibold">{t("Lời dặn thêm, song ngữ (không bắt buộc)", "Extra notes in both languages (optional)")}</summary>
                <div className="mt-4 space-y-4">
                <MathHelp />
                <div className="grid gap-5 lg:grid-cols-2">
                  <MathArea name="brief_en" lang="en" rows={9} label={t("Đề bài tiếng Anh", "English brief")} defaultValue={project?.brief_en} />
                  <MathArea name="brief_vi" lang="vi" rows={9} label={t("Đề bài tiếng Việt", "Vietnamese brief")} defaultValue={project?.brief_vi} />
                </div>
                </div>
                </details>
                <RubricEditor initial={rubric} locked={work.some((s) => s.graded_at)} />
                <Check name="published" label={t("Công bố cho học sinh", "Publish to students")} checked={project?.published} />
              </ActionForm>
              {!isNew && work.length === 0 && <DeleteButton table="projects" id={id} what={t("dự án", "project")} />}
            </>
          ) : <>{parts.length > 0 && <PlanView parts={parts} urls={urls} empty="" contents={t("Nội dung dự án", "In this project")} />}<MathText text={t(project.brief_vi || project.brief_en, project.brief_en || project.brief_vi)} /></>}
        </div>
      </Section>
      {!isNew && classes.length > 0 && <Section title={t("Giao dự án này cho lớp khác", "Set this project for another class")}><CopyFor action={copyProject.bind(null, id)} classes={classes} /></Section>}
    </Page>
  );
}
