import Link from "next/link";
import { must } from "@/lib/action";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { bySkill, type SkillScore } from "@/lib/tests";
import type { QuestionType } from "@/lib/types";
import { answerText } from "../lesson/answer-text";
import { MathInline } from "../math-text";
import { shortPrompt } from "../prompt";
import { SkillBars } from "../skill-bars";
import { Badge, Empty, Section, Stat } from "../ui";

type Mistake = { source: "lesson" | "test" | "sheet"; ref: string; type: QuestionType; prompt: string; options: string[]; answer: string; title_en: string; title_vi: string; wrong: number; tried: number; response: string; response_count: number };
type Report = { student_id: string; full_name: string; email: string; lessons_done: number; tests_done: number; test_avg: number | null; project_avg: number | null };
type Progress = { student_id: string; steps: number; answered: number; correct: number; tasks_done: number; last_at: string | null };
type Work = { kind: "task" | "test" | "project"; id: string; title_en: string; title_vi: string; due_at: string | null; done: number; total: number; waiting: number };

export async function Mistakes({ classId, limit = 8 }: { classId: string; limit?: number }) {
  const { t, lang } = await getT();
  const rows = must(await (await db()).rpc("common_mistakes", { p_class: classId, p_limit: limit })) as Mistake[];
  const href = (m: Mistake) => (m.source === "lesson" ? `/lessons/${m.ref}` : m.source === "test" ? `/teacher/questions/${m.ref}` : `/teacher/tasks/${m.ref}`);
  return (
    <Section title={t("Lỗi sai phổ biến", "Common mistakes")}>
      {rows.length ? (
        <>
          <ol className="divide-y divide-line rounded-xl border border-line bg-white">
            {rows.map((m, i) => {
              const item = { type: m.type, options: m.options, unit: "" };
              return (
                <li key={i} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <p lang="en" className="min-w-0 flex-1 basis-60 font-semibold wrap-anywhere"><MathInline text={shortPrompt(m.prompt)} /></p>
                    <Badge tone="wrong">{t(`${m.wrong}/${m.tried} em sai`, `${m.wrong} of ${m.tried} wrong`)}</Badge>
                  </div>
                  <p className="mt-1.5 text-sm wrap-anywhere">{t("Sai nhiều nhất", "Most common")}: <span lang="en"><MathInline text={answerText(item, m.response).slice(0, 300)} /></span> ({t(`${m.response_count} em`, `${m.response_count}`)}). {t("Đáp án", "Answer")}: <strong lang="en"><MathInline text={answerText(item, m.answer).slice(0, 300)} /></strong></p>
                  <p className="mt-1 text-sm text-navy-soft"><Link className="link" href={href(m)}>{title(m, lang) || t("Câu trong bài kiểm tra", "Question in a test")}</Link></p>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-sm text-navy-soft">{t("Tính trên câu máy chấm trong bài học, bài kiểm tra và phiếu. Một em sai ít nhất một lần được tính là một.", "From questions marked by the system in lessons, tests and worksheets. A student counts once if any of their answers was wrong.")}</p>
        </>
      ) : <Empty>{t("Chưa có câu trả lời sai nào được ghi nhận.", "No wrong answers recorded yet.")}</Empty>}
    </Section>
  );
}

const PATH = { task: "/teacher/tasks/", test: "/teacher/tests/", project: "/teacher/projects/" };

/** One class at a glance: results, each student's progress, common mistakes, work that was set. */
export async function ClassOverview({ classId }: { classId: string }) {
  const { t, lang } = await getT();
  const supabase = await db();
  const [r1, r2, r3, r4] = await Promise.all([
    supabase.rpc("class_report", { p_class: classId }), supabase.rpc("class_progress", { p_class: classId }),
    supabase.rpc("class_work", { p_class: classId }), supabase.rpc("skill_report", { p_class: classId }),
  ]);
  const students = must(r1) as Report[], work = must(r3) as Work[], skills = bySkill(must(r4) as SkillScore[]);
  const progress = new Map((must(r2) as Progress[]).map((p) => [p.student_id, p]));
  const tasks = work.filter((w) => w.kind === "task");
  const marks = students.flatMap((s) => (s.test_avg === null ? [] : [Number(s.test_avg)]));
  const asked = tasks.length * students.length, done = tasks.reduce((n, w) => n + w.done, 0);
  const KINDS = { task: t("Nhiệm vụ", "Task"), test: t("Bài kiểm tra", "Test"), project: t("Dự án", "Project") };
  return (
    <>
      <div className="mb-9 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat value={students.length} label={t("Học sinh", "Students")} />
        <Stat value={marks.length ? (marks.reduce((a, b) => a + b, 0) / marks.length).toFixed(1) : "–"} label={t("Điểm kiểm tra trung bình của lớp", "Class test average")} />
        <Stat value={asked ? `${Math.round((done / asked) * 100)}%` : "–"} label={t("Nhiệm vụ đã hoàn thành", "Tasks finished")} />
        <Stat value={work.reduce((n, w) => n + w.waiting, 0)} label={t("Bài chờ chấm", "Work to mark")} />
      </div>
      <Section title={t("Tiến độ từng học sinh", "Progress of each student")} action={<Link className="link text-sm" href={`/teacher/classes/${classId}`}>{t("Quản lý lớp", "Manage the class")}</Link>}>
        {students.length ? (
          <div className="table-wrap max-h-[28rem] overflow-y-auto"><table className="table">
            <thead><tr>{[t("Học sinh", "Student"), t("Nhiệm vụ", "Tasks"), t("Bước đã xong", "Steps"), t("Bài đã xong", "Lessons"), t("Câu đúng / đã làm", "Correct / answered"), t("Điểm KT TB", "Test average"), t("Điểm dự án", "Project average"), t("Gần nhất", "Last active")].map((h) => <th key={h} className="sticky top-0 bg-white">{h}</th>)}</tr></thead>
            <tbody>{students.map((s) => {
              const p = progress.get(s.student_id);
              return <tr key={s.student_id}><td><Link className="link" href={`/teacher/students/${s.student_id}`}>{s.full_name || s.email}</Link></td><td>{p?.tasks_done ?? 0}/{tasks.length}</td><td>{p?.steps ?? 0}</td><td>{s.lessons_done}</td><td>{p?.correct ?? 0}/{p?.answered ?? 0}</td><td>{s.test_avg ?? "–"}</td><td>{s.project_avg ?? "–"}</td><td className="whitespace-nowrap">{p?.last_at ? fmtDate(p.last_at, lang) : t("Chưa học", "Not started")}</td></tr>;
            })}</tbody>
          </table></div>
        ) : <Empty>{t("Lớp chưa có học sinh. Hãy gửi mã lớp cho các em.", "No students yet. Share the class code.")}</Empty>}
      </Section>
      {skills.length > 0 && <Section title={t("Kết quả lớp theo kĩ năng", "Class results by skill")}><div className="card"><SkillBars scores={skills} /></div></Section>}
      <Mistakes classId={classId} limit={5} />
      <Section title={t(`Bài đã giao (${work.length})`, `Work set (${work.length})`)}>
        {work.length ? (
          <div className="table-wrap max-h-96 overflow-y-auto"><table className="table">
            <thead><tr>{[t("Bài", "Work"), t("Loại", "Kind"), t("Hạn", "Due"), t("Đã nộp", "Handed in"), t("Chờ chấm", "To mark")].map((h) => <th key={h} className="sticky top-0 bg-white">{h}</th>)}</tr></thead>
            <tbody>{work.map((w) => <tr key={w.id}><td><Link className="link" href={PATH[w.kind] + w.id}>{title(w, lang)}</Link></td><td>{KINDS[w.kind]}</td><td className="whitespace-nowrap">{w.due_at ? fmtDate(w.due_at, lang) : "–"}</td><td>{w.done}/{w.total}</td><td>{w.waiting || "–"}</td></tr>)}</tbody>
          </table></div>
        ) : <Empty>{t("Chưa giao bài nào cho lớp này.", "Nothing has been set for this class yet.")}</Empty>}
      </Section>
    </>
  );
}
