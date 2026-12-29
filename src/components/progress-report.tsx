import Link from "next/link";
import { must } from "@/lib/action";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { STEP_LABEL, type Step } from "@/lib/lesson/steps";
import { db } from "@/lib/supabase/server";
import { outOfTen, rubricTotal, type Criterion } from "@/lib/types";
import type { Overview } from "@/lib/overview";
import { bySkill, KIND, type SkillScore, type TestKind } from "@/lib/tests";
import { MathInline } from "./math-text";
import { LessonProgress, LevelsSection, WordsLearned } from "./learning-parts";
import { Empty, Section, Stat } from "./ui";

type Titled = { title_en: string; title_vi: string };
type LessonRow = { completed_at: string; lesson: Titled };
type AttemptRow = { id: string; submitted_at: string; score: number; max_score: number; marked_at: string | null; test: Titled & { kind: TestKind } };
type WorkRow = Titled & { id: string; project_id: string; group_name: string | null; submitted_at: string; score: number | null; graded_at: string | null; rubric: Criterion[] };

type StudyRow = Titled & { lesson_id: string; steps: Step[]; answered: number; correct: number; tests: number; best: number | null; last_at: string };
type StepRow = { lesson_id: string; step: Step; done_at: string; lesson: Titled };
type LessonTestRow = { id: string; lesson_id: string; score: number; max_score: number; submitted_at: string; lesson: Titled };
type WritingRow = { lesson_id: string; content: string; updated_at: string; lesson: Titled };
type OpenRow = { id: number; response: string; answered_at: string; lesson: Titled; item: { prompt_en: string } | null };

/** One student's record. RLS decides who may read it: the student, their teachers, admins. */
export async function ProgressReport({ studentId, staff }: { studentId: string; staff: boolean }) {
  const { t, lang } = await getT();
  const supabase = await db();
  const [r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11] = await Promise.all([
    supabase.from("lesson_progress").select("completed_at, lesson:lessons!inner(title_en, title_vi)").eq("student_id", studentId).order("completed_at", { ascending: false }),
    supabase.from("attempts").select("id, submitted_at, score, max_score, marked_at, test:tests(title_en, title_vi, kind)").eq("student_id", studentId).not("submitted_at", "is", null).order("submitted_at", { ascending: false }),
    supabase.rpc("student_work", { p_student: studentId }),
    supabase.from("practice_answers").select("correct").eq("student_id", studentId),
    supabase.rpc("lesson_report", { p_student: studentId }),
    supabase.from("lesson_steps").select("lesson_id, step, done_at, lesson:lessons!inner(title_en, title_vi)").eq("student_id", studentId).neq("step", "test").order("done_at", { ascending: false }).limit(20),
    supabase.from("lesson_attempts").select("id, lesson_id, score, max_score, submitted_at, lesson:lessons!inner(title_en, title_vi)").eq("student_id", studentId).not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(20),
    supabase.from("lesson_writing").select("lesson_id, content, updated_at, lesson:lessons!inner(title_en, title_vi)").eq("student_id", studentId).neq("content", "").order("updated_at", { ascending: false }).limit(10),
    supabase.from("lesson_answers").select("id, response, answered_at, lesson:lessons!inner(title_en, title_vi), item:lesson_items!inner(prompt_en)").eq("student_id", studentId).eq("item.type", "open").eq("self_marked", false).order("id", { ascending: false }).limit(10),
    supabase.rpc("skill_report", { p_student: studentId }),
    supabase.rpc("student_overview", { p_student: studentId }),
  ]);
  const lessons = must(r1) as unknown as LessonRow[];
  const attempts = must(r2) as unknown as AttemptRow[];
  const works = must(r3) as unknown as WorkRow[];
  const practice = must(r4);
  const skills = bySkill(must(r10) as SkillScore[]);
  const study = must(r5) as StudyRow[];
  const overview = must(r11) as Overview;
  const openSteps = new Map(overview.lessons.map((l) => [l.id, l]));
  const untouched = overview.lessons.filter((l) => !l.last_at);
  const steps = must(r6) as unknown as StepRow[];
  const lessonTests = must(r7) as unknown as LessonTestRow[];
  const texts = [
    ...(must(r8) as unknown as WritingRow[]).map((w) => ({ at: w.updated_at, lesson: w.lesson, prompt: "", content: w.content })),
    ...(must(r9) as unknown as OpenRow[]).map((a) => ({ at: a.answered_at, lesson: a.lesson, prompt: a.item?.prompt_en ?? "", content: a.response })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  const history = [
    ...steps.map((s) => ({ at: s.done_at, what: `${t("Xong bước", "Finished")} ${t(...STEP_LABEL[s.step])}`, lesson: s.lesson, href: `/lessons/${s.lesson_id}?step=${s.step}` })),
    ...lessonTests.map((a) => ({ at: a.submitted_at, what: `${t("Kiểm tra cuối bài", "Lesson test")}: ${outOfTen(a.score, a.max_score)}/10`, lesson: a.lesson, href: `/lessons/${a.lesson_id}?step=test&attempt=${a.id}` })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
  return (
    <>
      <div className="mb-9 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat value={lessons.length} label={t("Bài học đã hoàn thành", "Lessons completed")} />
        <Stat value={`${practice.filter((p) => p.correct).length}/${practice.length}`} label={t("Câu luyện tập làm đúng", "Practice questions correct")} />
        <Stat value={attempts.length} label={t("Lượt kiểm tra đã nộp", "Tests submitted")} />
        <Stat value={works.length} label={t("Dự án đã nộp", "Projects submitted")} />
      </div>
      <LevelsSection overview={overview} tests={skills} />
      <Section title={t("Từ vựng đã học", "Words learned")}><WordsLearned words={overview.words} /></Section>
      <Section title={t("Kết quả theo bài học", "Results by lesson")}>
        {study.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("Bài học", "Lesson")}</th><th>{t("Bước đã xong", "Steps done")}</th><th>{t("Câu đúng / đã làm", "Correct / answered")}</th><th>{t("Điểm kiểm tra cao nhất", "Best lesson test")}</th><th>{t("Gần nhất", "Last active")}</th></tr></thead>
            <tbody>{study.map((l) => <tr key={l.lesson_id}><td><Link className="link" href={`/lessons/${l.lesson_id}`}>{title(l, lang)}</Link></td><td title={l.steps.map((s) => t(...STEP_LABEL[s])).join(", ")}>{openSteps.has(l.lesson_id) ? `${openSteps.get(l.lesson_id)!.done}/${openSteps.get(l.lesson_id)!.open}` : l.steps.length}</td><td>{l.correct}/{l.answered}</td><td>{l.best === null ? "–" : <strong>{Number(l.best)}</strong>}</td><td>{fmtDate(l.last_at, lang)}</td></tr>)}</tbody>
          </table></div>
        ) : <Empty>{t("Chưa học bài nào.", "No lessons started yet.")}</Empty>}
        {untouched.length > 0 && <details className="mt-3"><summary className="font-semibold text-navy-soft">{t(`${untouched.length} bài chưa học`, `${untouched.length} lessons not started`)}</summary><div className="mt-3"><LessonProgress lessons={untouched} /></div></details>}
      </Section>
      {history.length > 0 && (
        <Section title={t("Lịch sử học", "Learning history")}>
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {history.map((h, i) => <li key={i} className="flex flex-wrap justify-between gap-2 px-5 py-3"><span><Link className="link" href={h.href}>{h.what}</Link> <span className="text-navy-soft">{title(h.lesson, lang)}</span></span><span className="text-sm text-navy-soft">{fmtDate(h.at, lang)}</span></li>)}
          </ul>
        </Section>
      )}
      {texts.length > 0 && (
        <Section title={t("Bài viết và câu trả lời tự luận gần đây", "Recent written work")}>
          <div className="space-y-3">
            {texts.map((w, i) => (
              <details key={i} className="card py-4">
                <summary className="cursor-pointer font-semibold">{title(w.lesson, lang)} <span className="text-sm font-normal text-navy-soft">{fmtDate(w.at, lang)}</span></summary>
                {w.prompt && <div lang="en" className="mt-3 whitespace-pre-line text-navy-soft"><MathInline text={w.prompt} /></div>}
                <p lang="en" className="mt-3 whitespace-pre-line wrap-anywhere">{w.content}</p>
              </details>
            ))}
          </div>
        </Section>
      )}
      <Section title={t("Bài kiểm tra", "Tests")}>
        {attempts.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("Bài", "Test")}</th><th>{t("Loại", "Kind")}</th><th>{t("Điểm (thang 10)", "Mark (out of 10)")}</th><th>{t("Nộp lúc", "Submitted")}</th></tr></thead>
            <tbody>{attempts.map((a) => <tr key={a.id}><td><Link className="link" href={`/tests/attempt/${a.id}`}>{title(a.test, lang)}</Link></td><td>{KIND[a.test.kind].name}</td><td>{a.marked_at ? <strong>{outOfTen(a.score, a.max_score)}</strong> : t("Chờ chấm", "Not marked")}</td><td>{fmtDate(a.submitted_at, lang)}</td></tr>)}</tbody>
          </table></div>
        ) : <Empty>{t("Chưa nộp bài kiểm tra nào.", "No tests submitted yet.")}</Empty>}
      </Section>
      <Section title="Mini Projects">
        {works.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("Dự án", "Project")}</th><th>{t("Điểm", "Mark")}</th><th>{t("Nộp lúc", "Submitted")}</th></tr></thead>
            <tbody>{works.map((w) => <tr key={w.id}><td><Link className="link" href={staff ? `/teacher/projects/${w.project_id}#s-${w.id}` : `/projects/${w.project_id}`}>{title(w, lang)}</Link>{w.group_name && <span className="block text-navy-soft">{w.group_name}</span>}</td><td>{w.graded_at ? <strong>{w.score}/{rubricTotal(w.rubric)}</strong> : t("Chờ chấm", "Not graded")}</td><td>{fmtDate(w.submitted_at, lang)}</td></tr>)}</tbody>
          </table></div>
        ) : <Empty>{t("Chưa nộp dự án nào.", "No projects submitted yet.")}</Empty>}
      </Section>
      <Section title={t("Bài học đã hoàn thành", "Lessons completed")}>
        {lessons.length ? (
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {lessons.map((l, i) => <li key={i} className="flex flex-wrap justify-between gap-2 px-5 py-3"><span>{title(l.lesson, lang)}</span><span className="text-sm text-navy-soft">{fmtDate(l.completed_at, lang)}</span></li>)}
          </ul>
        ) : <Empty>{t("Chưa hoàn thành bài học nào.", "No lessons completed yet.")}</Empty>}
      </Section>
    </>
  );
}
