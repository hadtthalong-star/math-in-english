import Link from "next/link";
import { joinClass } from "@/actions/learn";
import { ActionForm } from "@/components/action-form";
import { LessonProgress, LevelsSection, recentFirst, WordsLearned } from "@/components/learning-parts";
import { TaskList, type Task } from "@/components/teach/task-list";
import { Empty, Page, Section, Stat } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title, viTitle } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import type { Overview } from "@/lib/overview";
import { bySkill, KIND, type SkillScore, type TestKind } from "@/lib/tests";
import { outOfTen } from "@/lib/types";

export default async function StudentZone() {
  const user = await requireUser("student");
  const { t, lang } = await getT();
  const supabase = await db();
  const [classes, tests, attempts, projects, submissions, lessonTests, myTasks, skillRows, overviewRow] = (
    await Promise.all([
      supabase.from("classes").select("id, name, school_year, teacher:profiles!teacher_id(full_name)").order("name"),
      supabase.from("tests").select("id, title_en, title_vi, kind, closes_at, duration_minutes").eq("published", true).order("created_at", { ascending: false }),
      supabase.from("attempts").select("id, test_id, score, max_score, submitted_at, marked_at, test:tests(title_en, title_vi, kind)").eq("student_id", user.id),
      supabase.from("projects").select("id, title_en, title_vi, due_at").eq("published", true).order("due_at"),
      supabase.from("submissions").select("project_id"),
      supabase.from("lesson_attempts").select("id, lesson_id, score, max_score, submitted_at, lesson:lessons!inner(title_en, title_vi)").eq("student_id", user.id).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(6),
      supabase.rpc("my_tasks"),
      supabase.rpc("skill_report", { p_student: user.id }),
      supabase.rpc("student_overview", { p_student: user.id }),
    ])
  ).map((r) => must(r as { data: any[] | null; error: { message: string } | null })); // eslint-disable-line @typescript-eslint/no-explicit-any

  const overview = overviewRow as unknown as Overview, lessons = overview.lessons;
  const tasks = (myTasks as Task[]).filter((x) => !x.done_at);
  const recent = recentFirst(lessons);
  const next = recent.find((l) => !l.completed) ?? lessons.find((l) => !l.completed);
  const finished = lessons.filter((l) => l.completed).length;
  const taken = new Set(attempts.map((a) => a.test_id));
  const todoTests = tests.filter((x) => !taken.has(x.id) && !(x.closes_at && Date.parse(x.closes_at) <= now()));
  const sent = new Set(submissions.map((s) => s.project_id));
  const todoProjects = projects.filter((p) => !sent.has(p.id));
  const marks = attempts.filter((a) => a.marked_at).map((a) => outOfTen(a.score, a.max_score));
  const open = tasks.length + todoTests.length + todoProjects.length;
  const results = [
    ...attempts.filter((a) => a.submitted_at).map((a) => ({ at: a.submitted_at as string, href: `/tests/attempt/${a.id}`, name: title(a.test, lang), kind: KIND[a.test.kind as TestKind].name, mark: a.marked_at ? outOfTen(a.score, a.max_score) : null })),
    ...lessonTests.map((a) => ({ at: a.submitted_at as string, href: `/lessons/${a.lesson_id}?step=test&attempt=${a.id}`, name: title(a.lesson, lang), kind: t("Kiểm tra cuối bài", "Lesson test"), mark: outOfTen(a.score, a.max_score) })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  const average = marks.length ? (marks.reduce((x, y) => x + y, 0) / marks.length).toFixed(1) : "–";

  return (
    <Page title={t(`Chào ${user.full_name}`, `Hello, ${user.full_name}`)} intro={user.grade ? `${t("Lớp", "Grade")} ${user.grade}` : undefined}>
      <div className="mb-9 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat value={`${finished}/${lessons.length}`} label={t("Bài học đã hoàn thành", "Lessons completed")} />
        <Stat value={open} label={t("Nhiệm vụ chưa hoàn thành", "Work still to do")} />
        <Stat value={overview.words.learned} label={t("Từ vựng đã học", "Words learned")} />
        <Stat value={average} label={t("Điểm trung bình Test Center (thang 10)", "Test Center average (out of 10)")} />
      </div>
      <div className="grid gap-x-8 lg:grid-cols-[1.6fr_1fr]">
        <div>
          {next && (
            <section className="mb-9 rounded-xl bg-navy p-6 text-white">
              <h2 className="text-sm font-semibold text-white/80">{next.last_at ? t("Học tiếp", "Carry on") : t("Bài học tiếp theo", "Your next lesson")}</h2>
              <p className="mt-1 text-xl font-bold">{next.title_en}</p>
              {viTitle(next) && <p className="text-white/80">{next.title_vi}</p>}
              <Link href={`/lessons/${next.id}`} className="btn btn-gold mt-5">{next.last_at ? t("Vào học", "Continue") : t("Bắt đầu học", "Start learning")}</Link>
            </section>
          )}
          <h2 className="mb-4 text-xl font-extrabold">{t("Nhiệm vụ chưa hoàn thành", "Work still to do")} ({open})</h2>
          {!open && <div className="mb-9"><Empty>{t("Em đã làm xong mọi việc được giao.", "You have finished everything that was set.")}</Empty></div>}
          {tasks.length > 0 && <Section title={t("Nhiệm vụ thầy cô giao", "Tasks from your teachers")} action={<Link className="link text-sm" href="/tasks">{t("Xem tất cả", "See all")}</Link>}><TaskList tasks={tasks.slice(0, 4)} /></Section>}
          {todoTests.length > 0 && <Section title={t("Bài kiểm tra chưa làm", "Tests to take")}>
              <ul className="space-y-3">
                {todoTests.map((x) => (
                  <li key={x.id} className="card flex flex-wrap items-center justify-between gap-3 py-4">
                    <div>
                      <p className="font-semibold">{title(x, lang)}</p>
                      <p className="text-sm text-navy-soft">
                        {KIND[x.kind as TestKind].name}, {x.duration_minutes} {t("phút", "minutes")}
                        {x.closes_at && `, ${t("hạn nộp", "due")} ${fmtDate(x.closes_at, lang)}`}
                      </p>
                    </div>
                    <Link className="btn btn-line btn-sm" href={`/tests/${x.id}`}>{t("Xem", "Open")}</Link>
                  </li>
                ))}
              </ul>
          </Section>}
          {todoProjects.length > 0 && <Section title={t("Dự án chưa nộp", "Projects to hand in")}>
              <ul className="space-y-3">
                {todoProjects.map((p) => (
                  <li key={p.id} className="card flex flex-wrap items-center justify-between gap-3 py-4">
                    <div>
                      <p className="font-semibold">{title(p, lang)}</p>
                      {p.due_at && <p className="text-sm text-navy-soft">{t("Hạn nộp", "Due")} {fmtDate(p.due_at, lang)}</p>}
                    </div>
                    <Link className="btn btn-line btn-sm" href={`/projects/${p.id}`}>{t("Xem", "Open")}</Link>
                  </li>
                ))}
              </ul>
          </Section>}
          <Section title={t("Tiến độ từng bài", "Progress by lesson")} action={<Link className="link text-sm" href="/progress">{t("Xem tất cả", "See all")}</Link>}>
            {recent.length ? <LessonProgress lessons={recent.slice(0, 6)} /> : <Empty>{t("Em chưa học bài nào.", "You have not started a lesson yet.")}</Empty>}
          </Section>
          <LevelsSection overview={overview} tests={bySkill(skillRows as SkillScore[])} />
        </div>
        <div>
        <Section title={t("Điểm kiểm tra", "Test marks")}>
          {results.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {results.map((r) => <li key={r.href} className="flex items-center justify-between gap-3 px-5 py-3"><span className="min-w-0"><Link className="link" href={r.href}>{r.name}</Link><span className="block text-sm text-navy-soft">{r.kind}, {fmtDate(r.at, lang)}</span></span><strong className="whitespace-nowrap tabular-nums">{r.mark === null ? t("Chờ chấm", "Not marked") : `${r.mark}/10`}</strong></li>)}
            </ul>
          ) : <Empty>{t("Em chưa nộp bài kiểm tra nào.", "You have not handed in a test yet.")}</Empty>}
        </Section>
        <Section title={t("Từ vựng đã học", "Words learned")}><WordsLearned words={overview.words} /></Section>
        <Section title={t("Lớp của em", "My classes")}>
          <div className="card space-y-5">
            {classes.length > 0 && (
              <ul className="space-y-3">
                {classes.map((c) => (
                  <li key={c.id}>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-sm text-navy-soft">{c.teacher?.full_name}, {c.school_year}</p>
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={joinClass} submit={t("Vào lớp", "Join class")} reset>
              <label className="block">
                <span className="label">{t("Mã lớp do giáo viên cung cấp", "Class code from your teacher")}</span>
                <input className="field uppercase" name="code" required maxLength={12} autoComplete="off" />
              </label>
            </ActionForm>
          </div>
        </Section>
        </div>
      </div>
    </Page>
  );
}
