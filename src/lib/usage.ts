import type { T } from "./lang";
import { KIND, type TestKind } from "./tests";
import type { Sheet } from "./xlsx";

type Titled = { title_en: string; title_vi: string };
/** What usage_report() returns: counts of recorded work between two dates. */
export type Usage = {
  unit: "day" | "week" | "month";
  totals: Record<"active_students" | "active_teachers" | "steps" | "answers" | "tests" | "handed_in" | "taught" | "tasks", number>;
  timeline: { from: string; students: number; actions: number }[];
  classes: { id: string; name: string; grade: number; school_year: string; teacher: string; students: number; active: number; steps: number; answers: number; tests: number; handed_in: number; test_avg: number | null; last_at: string | null }[];
  teachers: { id: string; name: string; active: boolean; classes: number; students: number; tasks: number; tests: number; projects: number; questions: number; sheets: number; plans: number; taught: number; marked: number; reviewed: number; last_at: string | null }[];
  materials: { grade: number; files: number; sections: number; approved: number; published: number; errors: number; lessons: number; studied: number }[];
  lessons: (Titled & { id: string; grade: number; students: number; actions: number })[];
  tests: (Titled & { id: string; kind: TestKind; grade: number; class_name: string | null; attempts: number; students: number; waiting: number; average: number | null })[];
  students: { id: string; name: string; grade: number | null; active: boolean; classes: string; days: number; steps: number; answers: number; lesson_tests: number; tests: number; test_avg: number | null; worksheets: number; projects: number; last_at: string | null }[];
};

export type Period = { from: string; to: string };
const DAY = 86400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const isDate = (s: unknown): s is string => typeof s === "string" && /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && iso(Date.parse(s)) === s;

/** The chosen dates, or the last 30 days in Vietnam. At most three years. */
export function period(from: unknown, to: unknown, now: number): Period {
  const today = iso(now + 7 * 3600_000);
  if (isDate(from) && isDate(to) && from <= to && (Date.parse(to) - Date.parse(from)) / DAY <= 1095) return { from, to };
  return lastDays(30, today);
}
export const lastDays = (n: number, today: string): Period => ({ from: iso(Date.parse(today) - (n - 1) * DAY), to: today });
export const dayText = (d: string) => d.split("-").reverse().join("/");
/** Label of one step on the time axis. */
export const slotText = (from: string, unit: Usage["unit"], t: T) =>
  unit === "month" ? `${from.slice(5, 7)}/${from.slice(0, 4)}` : unit === "week" ? t(`Tuần từ ${dayText(from).slice(0, 5)}`, `Week from ${dayText(from).slice(0, 5)}`) : dayText(from).slice(0, 5);

const when = (s: string | null) => (s ? new Date(s) : null);

export function usageSheets(u: Usage, p: Period, t: T): Sheet[] {
  const wide = 30;
  const name = (x: Titled) => t(x.title_vi, x.title_en);
  return [
    {
      name: t("Tổng quan", "Overview"), columns: [{ title: t("Chỉ số", "Figure"), width: 44 }, { title: t("Giá trị", "Value"), width: 24 }],
      rows: [
        [t("Từ ngày", "From"), dayText(p.from)], [t("Đến ngày", "To"), dayText(p.to)],
        [t("Học sinh có hoạt động", "Active students"), u.totals.active_students], [t("Giáo viên có hoạt động", "Active teachers"), u.totals.active_teachers],
        [t("Bước bài học đã xong", "Lesson steps finished"), u.totals.steps], [t("Câu đã trả lời", "Questions answered"), u.totals.answers],
        [t("Lượt kiểm tra đã nộp", "Tests submitted"), u.totals.tests], [t("Phiếu và dự án đã nộp", "Worksheets and projects handed in"), u.totals.handed_in],
        [t("Nhiệm vụ đã giao", "Tasks set"), u.totals.tasks], [t("Tiết dạy đã ghi nhật ký", "Lessons recorded as taught"), u.totals.taught],
      ],
    },
    {
      name: t("Theo thời gian", "Over time"), columns: [{ title: t("Bắt đầu từ", "Starting"), width: 16 }, { title: t("Học sinh hoạt động", "Active students") }, { title: t("Lượt hoạt động", "Actions") }],
      rows: u.timeline.map((x) => [dayText(x.from), x.students, x.actions]),
    },
    {
      name: t("Theo lớp", "By class"),
      columns: [t("Lớp", "Class"), t("Khối", "Grade"), t("Năm học", "School year"), t("Giáo viên", "Teacher"), t("Học sinh", "Students"), t("Có hoạt động", "Active"), t("Bước đã xong", "Steps"), t("Câu đã làm", "Answers"), t("Lượt kiểm tra", "Tests"), t("Bài đã nộp", "Handed in"), t("Điểm TB (thang 10)", "Average (of 10)"), t("Gần nhất", "Last active")].map((title, i) => ({ title, width: i === 0 || i === 3 ? 24 : i === 11 ? 18 : 13 })),
      rows: u.classes.map((c) => [c.name, c.grade, c.school_year, c.teacher, c.students, c.active, c.steps, c.answers, c.tests, c.handed_in, c.test_avg, when(c.last_at)]),
    },
    {
      name: t("Giáo viên", "Teachers"),
      columns: [t("Giáo viên", "Teacher"), t("Lớp", "Classes"), t("Học sinh", "Students"), t("Nhiệm vụ đã giao", "Tasks set"), t("Bài kiểm tra", "Tests"), t("Dự án", "Projects"), t("Câu hỏi", "Questions"), t("Phiếu bài tập", "Worksheets"), t("Giáo án", "Plans"), t("Tiết đã dạy", "Lessons taught"), t("Bài đã chấm", "Work marked"), t("Mục đã duyệt", "Sections reviewed"), t("Gần nhất", "Last active")].map((title, i) => ({ title, width: i === 0 ? wide : i === 12 ? 18 : 13 })),
      rows: u.teachers.map((x) => [x.name, x.classes, x.students, x.tasks, x.tests, x.projects, x.questions, x.sheets, x.plans, x.taught, x.marked, x.reviewed, when(x.last_at)]),
    },
    {
      name: t("Học sinh", "Students"),
      columns: [t("Học sinh", "Student"), t("Khối", "Grade"), t("Lớp", "Class"), t("Số ngày học", "Days active"), t("Bước đã xong", "Steps"), t("Câu đã làm", "Answers"), t("Kiểm tra cuối bài", "Lesson tests"), t("Bài kiểm tra", "Tests"), t("Điểm TB (thang 10)", "Average (of 10)"), t("Phiếu đã nộp", "Worksheets"), t("Dự án đã nộp", "Projects"), t("Gần nhất", "Last active")].map((title, i) => ({ title, width: i === 0 ? wide : i === 2 || i === 11 ? 18 : 13 })),
      rows: u.students.map((x) => [x.name, x.grade, x.classes, x.days, x.steps, x.answers, x.lesson_tests, x.tests, x.test_avg, x.worksheets, x.projects, when(x.last_at)]),
    },
    {
      name: t("Học liệu", "Materials"),
      columns: [t("Khối", "Grade"), t("Tệp gốc", "Files"), t("Mục", "Sections"), t("Đã duyệt", "Approved"), t("Đang xuất bản", "Published"), t("Lỗi chưa xử lý", "Open errors"), t("Bài học đang mở", "Open lessons"), t("Bài có học sinh học", "Lessons studied")].map((title) => ({ title, width: 16 })),
      rows: u.materials.map((m) => [m.grade, m.files, m.sections, m.approved, m.published, m.errors, m.lessons, m.studied]),
    },
    {
      name: t("Bài học được dùng", "Lessons used"), columns: [{ title: t("Bài học", "Lesson"), width: 50 }, { title: t("Khối", "Grade") }, { title: t("Học sinh", "Students") }, { title: t("Lượt hoạt động", "Actions") }],
      rows: u.lessons.map((l) => [name(l), l.grade, l.students, l.actions]),
    },
    {
      name: t("Bài kiểm tra", "Tests"),
      columns: [t("Bài kiểm tra", "Test"), t("Loại", "Kind"), t("Khối", "Grade"), t("Lớp", "Class"), t("Lượt nộp", "Submitted"), t("Học sinh", "Students"), t("Chờ chấm", "To mark"), t("Điểm TB (thang 10)", "Average (of 10)")].map((title, i) => ({ title, width: i === 0 ? 44 : 16 })),
      rows: u.tests.map((x) => [name(x), KIND[x.kind].name, x.grade, x.class_name ?? t("Cả khối", "Whole grade"), x.attempts, x.students, x.waiting, x.average]),
    },
  ];
}
