import Link from "next/link";
import { Suspense } from "react";
import { saveClass } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { ClassFields } from "@/components/class-fields";
import { ClassOverview } from "@/components/teach/class-overview";
import { Badge, Empty, Loading, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { MODULES, PERSONAL } from "@/lib/teach/modules";
import { rubricTotal, type Criterion } from "@/lib/types";

type ToMark = { id: string; submitted_at: string; student: { full_name: string }; test: { title_en: string; title_vi: string } };
type Graded = { id: string; graded_at: string; score: number; student: { full_name: string } | null; project: { id: string; title_en: string; title_vi: string; rubric: Criterion[] }; group: { name: string } | null };
type Pending = { id: string; submitted_at: string; student: { full_name: string }; project: { id: string; title_en: string; title_vi: string }; group: { name: string } | null };

export default async function TeacherZone({ searchParams }: PageProps<"/teacher">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const supabase = await db();
  const query = await searchParams;
  const [c, p, a, g, s, w] = await Promise.all([
    supabase.from("classes").select("id, name, grade, school_year, join_code, enrollments(count)").eq("teacher_id", user.id).order("name"),
    supabase.from("submissions").select("id, submitted_at, student:profiles!student_id(full_name), project:projects(id, title_en, title_vi), group:project_groups(name)").is("graded_at", null).order("submitted_at").limit(20),
    supabase.from("attempts").select("id, submitted_at, student:profiles!student_id(full_name), test:tests(title_en, title_vi)").not("submitted_at", "is", null).is("marked_at", null).order("submitted_at").limit(20),
    supabase.from("submissions").select("id, graded_at, score, student:profiles!student_id(full_name), project:projects!inner(id, title_en, title_vi, rubric), group:project_groups(name)", { count: "exact" }).eq("graded_by", user.id).order("graded_at", { ascending: false }).limit(5),
    supabase.from("teacher_docs").select("id, title, approved_at, updated_at, assignments(count)", { count: "exact" }).eq("owner_id", user.id).eq("kind", "worksheet").order("updated_at", { ascending: false }).limit(5),
    supabase.from("teacher_docs").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("kind", "worksheet").not("approved_at", "is", null),
  ]);
  const classes = must(c), pending = must(p) as unknown as Pending[], toMark = must(a) as unknown as ToMark[];
  const graded = must(g) as unknown as Graded[], sheets = must(s) as unknown as { id: string; title: string; approved_at: string | null; updated_at: string; assignments: [{ count: number }] }[];
  const chosen = classes.find((x) => x.id === query.class) ?? classes[0];
  return (
    <Page title={t(`Chào ${user.full_name}`, `Hello, ${user.full_name}`)}>
      <div className="mb-9 flex flex-wrap gap-3">
        <Link className="btn" href="/teacher/lessons/new">{t("Soạn bài học", "Write a lesson")}</Link>
        <Link className="btn btn-line" href="/teacher/questions/new">{t("Thêm câu hỏi", "Add a question")}</Link>
        <Link className="btn btn-line" href="/teacher/tests/new">{t("Tạo bài kiểm tra", "Create a test")}</Link>
        <Link className="btn btn-line" href="/teacher/projects/new">{t("Tạo dự án", "Create a project")}</Link>
      </div>
      {chosen && (
        <>
          <h2 className="mb-3 text-xl font-extrabold">{t("Tình hình lớp", "Class overview")}: {chosen.name}</h2>
          {classes.length > 1 && <nav aria-label={t("Chọn lớp", "Choose a class")} className="mb-5 flex flex-wrap gap-2">{classes.map((x) => <Link key={x.id} scroll={false} href={`/teacher?class=${x.id}`} aria-current={x.id === chosen.id ? "page" : undefined} className={`btn btn-sm ${x.id === chosen.id ? "" : "btn-line"}`}>{x.name}</Link>)}</nav>}
          <Suspense key={chosen.id} fallback={<Loading />}><ClassOverview classId={chosen.id} /></Suspense>
        </>
      )}
      <Section title={t("Dạy học", "Teaching")} action={<span className="flex flex-wrap gap-x-5">{PERSONAL.map(([href, vi, en]) => <Link key={href} className="link" href={href}>{t(vi, en)}</Link>)}</span>}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map(([href, name, vi, en]) => <li key={href}><Link href={href} className="block h-full rounded-xl border border-line bg-white p-4 hover:border-navy"><span className="block font-bold">{name}</span><span className="mt-1 block text-sm text-navy-soft">{t(vi, en)}</span></Link></li>)}
        </ul>
      </Section>
      <div className="grid gap-x-8 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <Section title={t("Quản lý lớp học", "Class Management")}>
            {classes.length ? (
              <ul className="grid gap-4 sm:grid-cols-2">
                {classes.map((c) => (
                  <li key={c.id} className="card">
                    <Link className="link text-lg" href={`/teacher/classes/${c.id}`}>{c.name}</Link>
                    <p className="mt-1 text-sm text-navy-soft">{t("Lớp", "Grade")} {c.grade}, {c.school_year}, {t(`${c.enrollments[0].count} học sinh`, `${c.enrollments[0].count} students`)}</p>
                    <p className="mt-3 text-sm">{t("Mã lớp", "Class code")}: <strong className="font-mono text-base">{c.join_code}</strong></p>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t("Tạo lớp đầu tiên, rồi gửi mã lớp cho học sinh để các em tự vào lớp.", "Create your first class, then share its code so students can join.")}</Empty>}
          </Section>
          <Section title={t("Bài kiểm tra chờ chấm", "Tests to mark")}>
            {toMark.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {toMark.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span><strong>{a.student.full_name}</strong>, {title(a.test, lang)}<span className="block text-sm text-navy-soft">{fmtDate(a.submitted_at, lang)}</span></span>
                    <Link className="btn btn-line btn-sm" href={`/tests/attempt/${a.id}`} aria-label={`${t("Chấm bài của", "Mark")} ${a.student.full_name}`}>{t("Chấm", "Mark")}</Link>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t("Không có câu tự luận nào chờ chấm.", "No written answers are waiting.")}</Empty>}
          </Section>
          <Section title={t("Dự án chờ chấm", "Projects to grade")}>
            {pending.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {pending.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span><strong>{s.group?.name ?? s.student.full_name}</strong>, {title(s.project, lang)}<span className="block text-sm text-navy-soft">{fmtDate(s.submitted_at, lang)}</span></span>
                    <Link className="btn btn-line btn-sm" href={`/teacher/projects/${s.project.id}#s-${s.id}`}>{t("Chấm", "Grade")}</Link>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t("Không có bài nào chờ chấm.", "Nothing is waiting to be graded.")}</Empty>}
          </Section>
          <Section title={t(`Dự án đã chấm (${g.count ?? 0})`, `Projects graded (${g.count ?? 0})`)}>
            {graded.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {graded.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span><Link className="link" href={`/teacher/projects/${x.project.id}#s-${x.id}`}>{x.group?.name ?? x.student?.full_name}</Link>, {title(x.project, lang)}<span className="block text-sm text-navy-soft">{fmtDate(x.graded_at, lang)}</span></span>
                    <strong className="tabular-nums">{Number(x.score)}/{rubricTotal(x.project.rubric)}</strong>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t("Thầy cô chưa chấm dự án nào.", "You have not graded any projects yet.")}</Empty>}
          </Section>
          <Section title={t(`Phiếu đã tạo (${s.count ?? 0}, đã duyệt ${w.count ?? 0})`, `Worksheets made (${s.count ?? 0}, ${w.count ?? 0} approved)`)} action={<Link className="link text-sm" href="/teacher/worksheets">{t("Xem tất cả", "See all")}</Link>}>
            {sheets.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {sheets.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <span className="min-w-0"><Link className="link wrap-anywhere" href={`/teacher/docs/${x.id}`}>{x.title}</Link><span className="block text-sm text-navy-soft">{fmtDate(x.updated_at, lang)}, {t(`đã giao ${x.assignments[0].count} lần`, `set ${x.assignments[0].count} times`)}</span></span>
                    <Badge tone={x.approved_at ? "right" : "plain"}>{x.approved_at ? t("Đã duyệt", "Approved") : t("Nháp", "Draft")}</Badge>
                  </li>
                ))}
              </ul>
            ) : <Empty>{t("Chưa có phiếu nào. Tạo phiếu trong AI Worksheet Studio.", "No worksheets yet. Make one in AI Worksheet Studio.")}</Empty>}
          </Section>
        </div>
        <Section title={t("Tạo lớp mới", "Create a class")}>
          <div className="card"><ActionForm action={saveClass} submit={t("Tạo lớp", "Create class")}><ClassFields /></ActionForm></div>
        </Section>
      </div>
    </Page>
  );
}
