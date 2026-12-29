import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { removeStudent, renewCode, saveClass } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { ClassFields } from "@/components/class-fields";
import { DeleteButton } from "@/components/form-bits";
import { SkillBars } from "@/components/skill-bars";
import { Mistakes } from "@/components/teach/class-overview";
import { Empty, Field, Loading, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { STEP_LABEL, type Step } from "@/lib/lesson/steps";
import { db } from "@/lib/supabase/server";
import { bySkill, percent, SKILL_SHORT, SKILLS, type SkillScore } from "@/lib/tests";

type Row = { student_id: string; full_name: string; email: string; lessons_done: number; tests_done: number; test_avg: number | null; projects_done: number; project_avg: number | null };

export default async function ClassPage({ params }: PageProps<"/teacher/classes/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: cls } = await supabase.from("classes").select("*").eq("id", id).maybeSingle();
  if (!cls) notFound();
  const rows = must(await supabase.rpc("class_report", { p_class: id })) as Row[];
  const skills = must(await supabase.rpc("skill_report", { p_class: id })) as (SkillScore & { student_id: string })[];
  const teachers = user.role === "admin" ? must(await supabase.from("profiles").select("id, full_name, email").in("role", ["teacher", "admin"]).order("full_name")) : [];
  const tasks = must(await supabase.from("assignments").select("id, title, kind, step, due_at").eq("class_id", id).order("created_at", { ascending: false }).limit(100));
  const report = tasks.length ? (must(await supabase.rpc("task_report", { p_assignments: tasks.map((x) => x.id) })) as { assignment_id: string; student_id: string; done_at: string | null }[]) : [];
  const finished = (key: "assignment_id" | "student_id", value: string) => report.filter((x) => x[key] === value && x.done_at).length;
  const taughtHere = must(await supabase.from("teach_log").select("id, title, taught_on, finished_at").eq("class_id", id).order("taught_on", { ascending: false }).limit(10));
  return (
    <Page title={cls.name} intro={`${t("Lớp", "Grade")} ${cls.grade}, ${cls.school_year}`}>
      <p className="mb-8 rounded-xl bg-navy px-6 py-5 text-white">
        {t("Mã lớp để học sinh nhập trong Student Zone:", "Class code for students to enter in Student Zone:")}{" "}
        <strong className="ml-1 font-mono text-2xl text-gold">{cls.join_code}</strong>
      </p>
      <Section title={t(`Nhiệm vụ đã giao (${tasks.length})`, `Tasks set (${tasks.length})`)}>
        {tasks.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("Nhiệm vụ", "Task")}</th><th>{t("Phần", "Part")}</th><th>{t("Hạn", "Due")}</th><th>{t("Hoàn thành", "Finished")}</th></tr></thead>
            <tbody>{tasks.map((x) => (
              <tr key={x.id}><td><Link className="link" href={`/teacher/tasks/${x.id}`}>{x.title}</Link></td><td>{x.kind === "worksheet" ? t("Phiếu bài tập", "Worksheet") : x.step ? t(...STEP_LABEL[x.step as Step]) : t("Cả bài học", "The whole lesson")}</td><td className="whitespace-nowrap">{x.due_at ? fmtDate(x.due_at, lang) : "–"}</td><td>{finished("assignment_id", x.id)}/{rows.length}</td></tr>
            ))}</tbody>
          </table></div>
        ) : <Empty>{t("Chưa giao nhiệm vụ nào. Mở một ", "Nothing set yet. Open a ")}<Link className="link" href="/lessons">{t("bài học", "lesson")}</Link>{t(" đã xuất bản hoặc một ", " that is published, or a ")}<Link className="link" href="/teacher/worksheets">{t("phiếu bài tập", "worksheet")}</Link>{t(" rồi chọn giao cho lớp.", ", and set it for the class.")}</Empty>}
      </Section>
      <Section title={t(`Học sinh (${rows.length})`, `Students (${rows.length})`)}>
        {rows.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr>
                <th>{t("Họ và tên", "Name")}</th><th>{t("Nhiệm vụ", "Tasks")}</th><th>{t("Bài học", "Lessons")}</th><th>{t("Bài kiểm tra", "Tests")}</th><th>{t("Điểm KT trung bình", "Test average")}</th><th>{t("Dự án", "Projects")}</th><th>{t("Điểm dự án", "Project average")}</th><th><span className="sr-only">{t("Thao tác", "Actions")}</span></th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student_id}>
                    <td><Link className="link" href={`/teacher/students/${r.student_id}`}>{r.full_name || r.email}</Link><span className="block text-navy-soft">{r.email}</span></td>
                    <td>{finished("student_id", r.student_id)}/{tasks.length}</td><td>{r.lessons_done}</td><td>{r.tests_done}</td><td>{r.test_avg ?? "–"}</td><td>{r.projects_done}</td><td>{r.project_avg ?? "–"}</td>
                    <td>
                      <ActionForm
                        className=""
                        action={async () => {
                          "use server";
                          return removeStudent(id, r.student_id);
                        }}
                        submit={t("Đưa khỏi lớp", "Remove")}
                        buttonClass="btn btn-danger btn-sm whitespace-nowrap"
                        confirm={t(`Đưa ${r.full_name} khỏi lớp? Kết quả học tập vẫn được giữ.`, `Remove ${r.full_name} from this class? Their results are kept.`)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t("Chưa có học sinh. Hãy gửi mã lớp ở trên cho các em.", "No students yet. Share the class code above.")}</Empty>}
        {rows.length > 0 && <p className="mt-2 text-sm text-navy-soft">{t("Điểm tính theo thang 10; bài kiểm tra lấy lượt cao nhất.", "Marks are out of 10; each test counts its best attempt.")}</p>}
      </Section>
      {skills.length > 0 && (
        <Section title={t("Năng lực theo kĩ năng", "Level by skill")}>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <div className="card"><h3 className="mb-4 font-bold">{t("Cả lớp", "The whole class")}</h3><SkillBars scores={bySkill(skills)} /></div>
            <div className="table-wrap max-h-[30rem] overflow-y-auto"><table className="table">
              <thead><tr><th>{t("Học sinh", "Student")}</th>{SKILLS.map((s) => <th key={s}>{SKILL_SHORT[s]}</th>)}</tr></thead>
              <tbody>{rows.filter((r) => skills.some((x) => x.student_id === r.student_id)).map((r) => <tr key={r.student_id}><td>{r.full_name || r.email}</td>{SKILLS.map((s) => { const x = skills.find((y) => y.student_id === r.student_id && y.skill === s); return <td key={s} className="tabular-nums">{x ? `${percent(x)}%` : "–"}</td>; })}</tr>)}</tbody>
            </table></div>
          </div>
        </Section>
      )}
      {rows.length > 0 && <Suspense fallback={<Loading />}><Mistakes classId={id} limit={10} /></Suspense>}
      {taughtHere.length > 0 && <Section title={t("Các tiết đã dạy", "Lessons taught")}><ul className="divide-y divide-line rounded-xl border border-line bg-white">{taughtHere.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-2 px-5 py-3"><Link className="link" href={`/teacher/log/${x.id}`}>{x.title}</Link><span className="text-sm text-navy-soft">{x.taught_on.split("-").reverse().join("/")}</span></li>)}</ul></Section>}
      <Section title={t("Thông tin lớp", "Class details")}>
        <div className="card max-w-xl">
          <ActionForm action={saveClass} submit={t("Lưu", "Save")}>
            <ClassFields row={cls} />
            {teachers.length > 0 && (
              <Field label={t("Giáo viên phụ trách", "Teacher")}>
                <select className="field" name="teacher_id" defaultValue={cls.teacher_id}>{teachers.map((x) => <option key={x.id} value={x.id}>{x.full_name || x.email}</option>)}</select>
              </Field>
            )}
          </ActionForm>
          <ActionForm
            className="mt-6 space-y-2"
            action={async () => {
              "use server";
              return renewCode(id);
            }}
            submit={t("Đổi mã lớp", "Change class code")}
            buttonClass="btn btn-line"
            confirm={t("Đổi mã lớp? Mã cũ sẽ không dùng được nữa.", "Change the class code? The old one will stop working.")}
          />
          <DeleteButton table="classes" id={id} what={t("lớp", "class")} />
        </div>
      </Section>
    </Page>
  );
}
