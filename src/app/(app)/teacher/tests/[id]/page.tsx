import Link from "next/link";
import { notFound } from "next/navigation";
import { copyTest, saveTest } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { AudienceSelect, Check, CopyFor, DeleteButton, Titles } from "@/components/form-bits";
import { MathInline } from "@/components/math-text";
import { shortPrompt } from "@/components/prompt";
import { SkillBars } from "@/components/skill-bars";
import { TestFields } from "@/components/test-form";
import { Badge, Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, title, toLocalInput } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { scopes, type BankQuestion } from "@/lib/teach/test-bank";
import { bySkill, isKind, KIND, percent, SKILL_SHORT, SKILLS, type SkillScore, type TestKind } from "@/lib/tests";
import { outOfTen } from "@/lib/types";

type Attempt = { id: string; student_id: string; started_at: string; submitted_at: string | null; marked_at: string | null; score: number; max_score: number; student: { full_name: string } };
type Stat = { question_id: string; correct: number; total: number; share: number | null };
type Pick = { points: number; question: Omit<BankQuestion, "topic"> };

export default async function TestEditor({ params, searchParams }: PageProps<"/teacher/tests/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const asked = await searchParams;
  const isNew = id === "new";
  const supabase = await db();
  if (!isNew) {
    const { error } = await supabase.rpc("finalize_expired", { p_test: id });
    if (error) notFound();
  }
  const { data: test } = isNew ? { data: null } : await supabase.from("tests").select("*").eq("id", id).maybeSingle();
  if (!isNew && !test) notFound();
  const editable = isNew || user.role === "admin" || test.created_by === user.id;
  const kind: TestKind = test?.kind ?? (isKind(asked.kind) ? asked.kind : "progress");
  const picks = (isNew ? [] : must(await supabase.from("test_questions").select("points, position, question:questions(*)").eq("test_id", id).order("position"))) as unknown as Pick[];
  const [classes, scope] = await Promise.all([supabase.from("classes").select("id, name").order("name").then(must), scopes(supabase, lang)]);
  const attempts = (isNew ? [] : must(await supabase.from("attempts").select("id, student_id, started_at, submitted_at, marked_at, score, max_score, student:profiles!student_id(full_name)").eq("test_id", id).order("started_at", { ascending: false }))) as unknown as Attempt[];
  const stats = new Map(isNew ? [] : (must(await supabase.rpc("test_question_stats", { p_test: id })) as Stat[]).map((s) => [s.question_id, s]));
  const skills = (isNew ? [] : must(await supabase.rpc("skill_report", { p_test: id }))) as (SkillScore & { student_id: string })[];
  const roster = test?.class_id && attempts.length ? (must(await supabase.from("enrollments").select("student_id, student:profiles!student_id(full_name)").eq("class_id", test.class_id)) as unknown as { student_id: string; student: { full_name: string } | null }[]) : [];
  const absent = roster.filter((r) => !attempts.some((a) => a.student_id === r.student_id)).map((r) => r.student?.full_name ?? "").sort();
  const locked = attempts.length > 0;
  const tested = SKILLS.filter((s) => skills.some((x) => x.skill === s));
  const people = [...new Map(attempts.map((a) => [a.student_id, a.student.full_name]))].filter(([sid]) => skills.some((x) => x.student_id === sid));
  return (
    <Page title={isNew ? t("Tạo bài kiểm tra", "Create a test") : title(test, lang)} intro={isNew ? undefined : KIND[kind].name} action={<Link className="btn btn-line" href="/teacher/tests">{t("Về danh sách", "Back to all tests")}</Link>}>
      {!isNew && (
        <Section title={t("Kết quả", "Results")}>
          {attempts.length ? (
            <div className="grid items-start gap-5 lg:grid-cols-2">
              <div className="min-w-0">
                <div className="table-wrap max-h-[30rem] overflow-y-auto">
                  <table className="table">
                    <thead><tr><th>{t("Học sinh", "Student")}</th><th>{t("Điểm", "Mark")}</th><th>{t("Nộp lúc", "Submitted")}</th></tr></thead>
                    <tbody>
                      {attempts.map((a) => (
                        <tr key={a.id}>
                          <td><Link className="link" href={`/tests/attempt/${a.id}`}>{a.student.full_name}</Link></td>
                          <td>{a.marked_at ? <strong>{outOfTen(a.score, a.max_score)}</strong> : a.submitted_at ? <Badge tone="gold">{t("Chờ chấm", "To mark")}</Badge> : "–"}</td>
                          <td>{a.submitted_at ? fmtDate(a.submitted_at, lang) : t("Đang làm", "In progress")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {absent.length > 0 && <p className="mt-3 text-sm"><strong>{t(`Chưa làm (${absent.length})`, `Not taken (${absent.length})`)}:</strong> {absent.join(", ")}</p>}
              </div>
              <div className="card">
                <h3 className="mb-3 font-bold">{t("Kết quả từng câu", "Results by question")}</h3>
                <ol className="space-y-3">
                  {picks.map(({ question: q }, i) => {
                    const s = stats.get(q.id);
                    const pct = Math.round(Number(s?.share ?? 0) * 100);
                    return (
                      <li key={q.id}>
                        <div className="flex justify-between gap-4 text-sm">
                          <span className="min-w-0 wrap-anywhere">{i + 1}. <MathInline text={shortPrompt(q.prompt_en)} /></span>
                          <strong className="whitespace-nowrap tabular-nums">{!s ? "–" : q.type === "open" ? `${t("TB", "avg")} ${pct}%` : `${s.correct}/${s.total}`}</strong>
                        </div>
                        <div aria-hidden className="mt-1 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-navy" style={{ width: `${pct}%` }} /></div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          ) : <Empty>{t("Chưa có học sinh nào làm bài này.", "No students have taken this test yet.")}</Empty>}
        </Section>
      )}
      {skills.length > 0 && (
        <Section title={t("Kết quả theo kĩ năng", "Results by skill")}>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <div className="card"><h3 className="mb-4 font-bold">{t("Cả nhóm học sinh đã làm", "Everyone who took it")}</h3><SkillBars scores={bySkill(skills)} /></div>
            <div className="min-w-0">
              <div className="table-wrap max-h-[30rem] overflow-y-auto"><table className="table">
                <thead><tr><th>{t("Học sinh", "Student")}</th>{tested.map((s) => <th key={s}>{SKILL_SHORT[s]}</th>)}</tr></thead>
                <tbody>{people.map(([sid, name]) => <tr key={sid}><td>{name}</td>{tested.map((s) => { const x = skills.find((r) => r.student_id === sid && r.skill === s); return <td key={s} className="tabular-nums">{x ? `${percent(x)}%` : "–"}</td>; })}</tr>)}</tbody>
              </table></div>
              <p className="mt-2 text-sm text-navy-soft">{t("Tính trên lượt cao nhất đã chấm xong của mỗi học sinh.", "From each student's best fully marked attempt.")}</p>
            </div>
          </div>
        </Section>
      )}
      {editable ? (
        <Section title={t("Thiết lập", "Settings")}>
          <div className="card">
            <ActionForm key={String(locked)} action={saveTest} submit={t("Lưu bài kiểm tra", "Save test")} className="space-y-5">
              <input type="hidden" name="id" value={isNew ? "" : id} />
              <Titles row={test} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Mở lúc (giờ Việt Nam, để trống = mở ngay)", "Opens (Vietnam time, blank = now)")}><input className="field" type="datetime-local" name="opens_at" defaultValue={toLocalInput(test?.opens_at)} /></Field>
                <Field label={t("Hạn nộp (để trống = không đóng)", "Due (blank = never closes)")}><input className="field" type="datetime-local" name="closes_at" defaultValue={toLocalInput(test?.closes_at)} /></Field>
              </div>
              <TestFields
                scope={scope} kind={kind} locked={locked} minutes={test?.duration_minutes ?? KIND[kind].minutes}
                place={{ grade: test?.grade ?? 6, topic: test?.topic_id ?? "", lesson: test?.lesson_id ?? "" }}
                initial={picks.map(({ points, question: q }) => ({ id: q.id, prompt_en: q.prompt_en, skill: q.skill, type: q.type, practice: q.practice, source_label: q.source_label, points: Number(points) }))}
              >
                <AudienceSelect classes={classes} value={test?.class_id} />
                <Field label={t("Số lượt làm", "Attempts allowed")}><input className="field" type="number" name="max_attempts" min={1} max={20} required defaultValue={test?.max_attempts ?? 1} /></Field>
              </TestFields>
              <div>
                <Check name="show_answers" label={t("Cho xem đáp án sau khi nộp (sau hạn nộp, nếu có)", "Show answers after submission (after the due time, if set)")} checked={test?.show_answers ?? true} />
                <Check name="published" label={t("Công bố cho học sinh", "Publish to students")} checked={test?.published} />
              </div>
            </ActionForm>
            {!isNew && !locked && <DeleteButton table="tests" id={id} what={t("bài kiểm tra", "test")} />}
          </div>
        </Section>
      ) : (
        <Section title={t("Câu hỏi", "Questions")}>
          <ol className="card list-decimal space-y-3 pl-10">{picks.map(({ question: q }) => <li key={q.id}><MathInline text={shortPrompt(q.prompt_en)} /></li>)}</ol>
        </Section>
      )}
      {!isNew && classes.length > 0 && <Section title={t("Giao bài này cho lớp khác", "Set this test for another class")}><CopyFor action={copyTest.bind(null, id)} classes={classes} /></Section>}
    </Page>
  );
}
