import Link from "next/link";
import { ColumnChart } from "@/components/column-chart";
import { Badge, Empty, Page, Section, Stat } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { KIND } from "@/lib/tests";
import { dayText, lastDays, period, slotText, type Usage } from "@/lib/usage";

type Stats = Record<"students" | "teachers" | "locked" | "classes" | "lessons" | "questions" | "tests" | "ungraded", number>;

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="table-wrap max-h-[34rem] overflow-y-auto"><table className="table">
      <thead><tr>{head.map((h) => <th key={h} className="sticky top-0 bg-white">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? "tabular-nums" : "min-w-40"}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  await requireUser("admin");
  const { t, lang } = await getT();
  const query = await searchParams;
  const p = period(query.from, query.to, now());
  const today = period(undefined, undefined, now()).to;
  const supabase = await db();
  const [r1, r2] = await Promise.all([supabase.rpc("admin_stats"), supabase.rpc("usage_report", { p_from: p.from, p_to: p.to })]);
  const s = must(r1) as Stats, u = must(r2) as Usage;
  const at = (v: string | null) => (v ? <span className="whitespace-nowrap">{fmtDate(v, lang)}</span> : "–");
  const none = t("Chưa có hoạt động nào trong khoảng thời gian này.", "Nothing was recorded in this period.");
  const table = t("Xem bảng số liệu", "See the numbers");
  return (
    <Page title="Admin Dashboard" action={<a className="btn btn-gold" href={`/admin/export?from=${p.from}&to=${p.to}`} download>{t("Xuất Excel", "Export to Excel")}</a>}>
      <Section title={t("Toàn trường hiện nay", "The school today")}>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat value={s.students} label={t("Học sinh", "Students")} />
          <Stat value={s.teachers} label={t("Giáo viên", "Teachers")} />
          <Stat value={s.classes} label={t("Lớp", "Classes")} />
          <Stat value={s.locked} label={t("Tài khoản bị khóa", "Locked accounts")} />
          <Stat value={s.lessons} label={t("Bài học đã công bố", "Published lessons")} />
          <Stat value={s.questions} label={t("Câu hỏi trong ngân hàng", "Questions in the bank")} />
          <Stat value={s.tests} label={t("Bài kiểm tra đã công bố", "Published tests")} />
          <Stat value={s.ungraded} label={t("Bài chờ chấm", "Work to mark")} />
        </div>
      </Section>
      <Section title={t(`Mức độ sử dụng, ${dayText(p.from)} đến ${dayText(p.to)}`, `Use from ${dayText(p.from)} to ${dayText(p.to)}`)}>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          {[7, 30, 90].map((n) => {
            const q = lastDays(n, today), here = q.from === p.from && q.to === p.to;
            return <Link key={n} href={`/admin?from=${q.from}&to=${q.to}`} aria-current={here ? "page" : undefined} className={`btn btn-sm ${here ? "" : "btn-line"}`}>{t(`${n} ngày`, `${n} days`)}</Link>;
          })}
          <label className="text-sm font-semibold">{t("Từ", "From")}<input key={p.from} className="field mt-1 py-1.5!" type="date" name="from" defaultValue={p.from} max={today} required /></label>
          <label className="text-sm font-semibold">{t("Đến", "To")}<input key={p.to} className="field mt-1 py-1.5!" type="date" name="to" defaultValue={p.to} required /></label>
          <button className="btn btn-line btn-sm">{t("Xem", "Show")}</button>
        </form>
        <div className="mb-5 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat value={u.totals.active_students} label={t("Học sinh có hoạt động", "Active students")} />
          <Stat value={u.totals.active_teachers} label={t("Giáo viên có hoạt động", "Active teachers")} />
          <Stat value={u.totals.steps} label={t("Bước bài học đã xong", "Lesson steps finished")} />
          <Stat value={u.totals.answers} label={t("Câu đã trả lời", "Questions answered")} />
          <Stat value={u.totals.tests} label={t("Lượt kiểm tra đã nộp", "Tests submitted")} />
          <Stat value={u.totals.handed_in} label={t("Phiếu và dự án đã nộp", "Worksheets and projects handed in")} />
          <Stat value={u.totals.tasks} label={t("Nhiệm vụ đã giao", "Tasks set")} />
          <Stat value={u.totals.taught} label={t("Tiết dạy đã ghi nhật ký", "Lessons recorded as taught")} />
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <ColumnChart title={t("Học sinh có hoạt động", "Active students")} points={u.timeline.map((x) => ({ label: slotText(x.from, u.unit, t), value: x.students }))} table={table} />
          <ColumnChart title={t("Lượt hoạt động của học sinh", "Student actions")} points={u.timeline.map((x) => ({ label: slotText(x.from, u.unit, t), value: x.actions }))} table={table} />
        </div>
        <p className="mt-3 max-w-prose text-sm text-navy-soft">{t("Hoạt động là việc học sinh xong một bước, trả lời câu hỏi hoặc nộp bài. Lượt chỉ mở xem trang không được ghi nhận.", "An action is a finished step, an answer or work handed in. Just opening a page is not recorded.")}</p>
      </Section>
      <Section title={t("Theo lớp", "By class")}>
        <Table empty={t("Chưa có lớp nào. Giáo viên tạo lớp trong Teacher Zone.", "No classes yet. Teachers create them in Teacher Zone.")}
          head={[t("Lớp", "Class"), t("Giáo viên", "Teacher"), t("Có hoạt động", "Active"), t("Bước đã xong", "Steps"), t("Câu đã làm", "Answers"), t("Lượt kiểm tra", "Tests"), t("Bài đã nộp", "Handed in"), t("Điểm TB", "Average"), t("Gần nhất", "Last active")]}
          rows={u.classes.map((c) => [<><Link key="n" className="link" href={`/teacher/classes/${c.id}`}>{c.name}</Link><span className="block text-navy-soft">{t("Khối", "Grade")} {c.grade}, {c.school_year}</span></>, c.teacher, `${c.active}/${c.students}`, c.steps, c.answers, c.tests, c.handed_in, c.test_avg ?? "–", at(c.last_at)])} />
      </Section>
      <Section title={t("Hoạt động của giáo viên", "Teachers")}>
        <Table empty={t("Chưa có giáo viên nào.", "No teachers yet.")}
          head={[t("Giáo viên", "Teacher"), t("Lớp", "Classes"), t("Giao nhiệm vụ", "Tasks set"), t("Bài kiểm tra", "Tests"), t("Dự án", "Projects"), t("Câu hỏi", "Questions"), t("Phiếu", "Sheets"), t("Giáo án", "Plans"), t("Tiết đã dạy", "Taught"), t("Đã chấm", "Marked"), t("Mục đã duyệt", "Reviewed"), t("Gần nhất", "Last active")]}
          rows={u.teachers.map((x) => [<>{x.name}{!x.active && <> <Badge tone="wrong">{t("Bị khóa", "Locked")}</Badge></>}</>, x.classes, x.tasks, x.tests, x.projects, x.questions, x.sheets, x.plans, x.taught, x.marked, x.reviewed, at(x.last_at)])} />
      </Section>
      <Section title={t("Học liệu", "Materials")}>
        <Table empty="" head={[t("Khối", "Grade"), t("Tệp gốc", "Files"), t("Mục", "Sections"), t("Đã duyệt", "Approved"), t("Đang xuất bản", "Published"), t("Lỗi chưa xử lý", "Open errors"), t("Bài học đang mở", "Open lessons"), t("Bài có học sinh học", "Lessons studied")]}
          rows={u.materials.map((m) => [<strong key="g">{m.grade}</strong>, m.files, m.sections, m.approved, m.published, m.errors, m.lessons, m.studied])} />
      </Section>
      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title={t("Bài học được dùng nhiều nhất", "Most used lessons")}>
          <Table empty={none} head={[t("Bài học", "Lesson"), t("Khối", "Grade"), t("Học sinh", "Students"), t("Lượt", "Actions")]} rows={u.lessons.slice(0, 10).map((l) => [<Link key="l" className="link" href={`/lessons/${l.id}`}>{title(l, lang)}</Link>, l.grade, l.students, l.actions])} />
        </Section>
        <Section title={t("Bài kiểm tra có học sinh nộp", "Tests handed in")}>
          <Table empty={none} head={[t("Bài kiểm tra", "Test"), t("Lượt nộp", "Submitted"), t("Chờ chấm", "To mark"), t("Điểm TB", "Average")]} rows={u.tests.slice(0, 50).map((x) => [<><Link key="x" className="link" href={`/teacher/tests/${x.id}`}>{title(x, lang)}</Link><span className="block text-navy-soft">{KIND[x.kind].name}, {x.class_name ?? `${t("khối", "grade")} ${x.grade}`}</span></>, x.attempts, x.waiting, x.average ?? "–"])} />
        </Section>
      </div>
      <p className="max-w-prose text-sm text-navy-soft">{t("Tệp Excel có thêm bảng theo từng học sinh (họ tên, lớp, không kèm email). Điểm theo thang 10. Hãy giữ tệp cẩn thận vì có dữ liệu học sinh.", "The Excel file also lists each student (name and class, no email). Marks are out of 10. Keep the file safe: it holds student data.")}</p>
    </Page>
  );
}
