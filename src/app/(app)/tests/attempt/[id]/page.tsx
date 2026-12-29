import Link from "next/link";
import { notFound } from "next/navigation";
import { markAttempt } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { MathInline, MathText } from "@/components/math-text";
import { Prompt } from "@/components/prompt";
import { SkillBars } from "@/components/skill-bars";
import { TestRunner } from "@/components/test-runner";
import { Badge, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths } from "@/lib/teach/plan";
import { bySkill, KIND, SKILL_SHORT, type TestKind } from "@/lib/tests";
import { outOfTen, type Question, type Skill } from "@/lib/types";

type Row = { position: number; points: number; question: Question };
type Answer = { question_id: string; response: string; is_correct: boolean | null; points: number | null; max_points: number | null; skill: Skill; comment: string };
type Key = { question_id: string; answer: string; explanation_en: string; explanation_vi: string };

export default async function Attempt({ params }: PageProps<"/tests/attempt/[id]">) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const load = () => supabase.from("attempts").select("*, test:tests(*), student:profiles!student_id(full_name)").eq("id", id).maybeSingle();
  let { data: attempt } = await load();
  if (!attempt) notFound();
  const mine = attempt.student_id === user.id;
  if (mine && !attempt.submitted_at && Date.parse(attempt.expires_at) <= now()) {
    const { error } = await supabase.rpc("submit_attempt", { p_attempt: id });
    if (error) throw error;
    attempt = must(await load());
  }
  const rows = must(
    await supabase.from("test_questions").select("position, points, question:questions(*)").eq("test_id", attempt.test_id).order("position"),
  ) as unknown as Row[];
  const answers = must(await supabase.from("attempt_answers").select("*").eq("attempt_id", id)) as Answer[];
  const byId = new Map(answers.map((a) => [a.question_id, a]));
  const urls = await assetUrls(supabase, imagePaths(rows.map((r) => r.question.prompt_en)));

  if (!attempt.submitted_at) {
    if (!mine)
      return <Page title={title(attempt.test, lang)} intro={t(`${attempt.student.full_name} đang làm bài.`, `${attempt.student.full_name} is still taking this test.`)}>{null}</Page>;
    return (
      <Page title={title(attempt.test, lang)}>
        <TestRunner
          attemptId={id}
          questions={rows.map((r) => r.question)}
          urls={urls}
          saved={Object.fromEntries(answers.map((a) => [a.question_id, a.response]))}
          remaining={Date.parse(attempt.expires_at) - now()}
        />
      </Page>
    );
  }

  const keys = new Map((must(await supabase.rpc("attempt_review", { p_attempt: id })) as Key[]).map((k) => [k.question_id, k]));
  const show = (q: Question, value: string) =>
    !value ? t("Không trả lời", "No answer") : q.type === "mcq" ? <MathInline text={q.options[Number(value)] ?? value} /> : q.type === "truefalse" ? (value === "true" ? "True" : "False") : value;
  const waiting = answers.filter((a) => a.points === null).length;
  const skills = bySkill(answers);
  // Teachers mark written answers, and can put right a short one.
  const marking = !mine && rows.some((r) => r.question.type === "open" || r.question.type === "text");
  const list = (
    <ol className="space-y-4">
      {rows.map(({ question: q }, i) => {
        const a = byId.get(q.id);
        const k = keys.get(q.id);
        const max = Number(a?.max_points ?? 0);
        const points = a?.points ?? null;
        return (
          <li key={q.id} className="card">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <span className="font-extrabold">{t("Câu", "Question")} {i + 1}</span>
              <span className="flex flex-wrap items-center gap-2">
                <Badge>{SKILL_SHORT[a?.skill ?? q.skill]}</Badge>
                {points === null ? <Badge tone="gold">{t("Chờ chấm", "Not marked yet")}</Badge>
                  : q.type === "open" ? <Badge tone={points >= max ? "right" : "plain"}>{points}/{max} {t("điểm", "points")}</Badge>
                  : <Badge tone={points >= max ? "right" : "wrong"}>{points >= max ? t("Đúng", "Correct") : points > 0 ? t("Đúng một phần", "Partly correct") : t("Chưa đúng", "Not correct")}</Badge>}
              </span>
            </div>
            <Prompt lang="en" text={q.prompt_en} urls={urls} source={Boolean(q.source_label)} />
            <dl className="mt-3 grid gap-x-3 gap-y-1 sm:grid-cols-[max-content_1fr]">
              <dt className="text-navy-soft">{mine ? t("Em trả lời", "Your answer") : t("Trả lời", "Answer given")}</dt>
              <dd className="font-semibold wrap-anywhere whitespace-pre-wrap">{show(q, a?.response ?? "")}</dd>
              {k?.answer && (q.type === "open"
                ? <><dt className="text-navy-soft">{t("Bài mẫu", "Model answer")}</dt><dd><Prompt lang="en" text={k.answer} source /></dd></>
                : <><dt className="text-navy-soft">{t("Đáp án", "Correct answer")}</dt><dd className="font-semibold">{q.type === "text" ? k.answer.split("|").map((x) => x.trim()).join(t(" hoặc ", " or ")) : show(q, k.answer)} {q.unit}</dd></>)}
            </dl>
            {k && (k.explanation_en || k.explanation_vi) && (
              <div className="mt-4 rounded-lg bg-mist p-4"><MathText text={t(k.explanation_vi || k.explanation_en, k.explanation_en || k.explanation_vi)} /></div>
            )}
            {marking && (q.type === "open" || q.type === "text") ? (
              <div className="mt-4 grid gap-3 rounded-lg border border-line p-4 sm:grid-cols-[8rem_1fr]">
                <label className="block"><span className="label">{t("Điểm", "Points")} (0–{max})</span><input className="field" type="number" name={`points:${q.id}`} aria-label={t(`Điểm câu ${i + 1}`, `Points for question ${i + 1}`)} min={0} max={max} step={0.25} defaultValue={points ?? ""} /></label>
                <label className="block"><span className="label">{t("Nhận xét", "Feedback")}</span><textarea className="field" name={`comment:${q.id}`} aria-label={t(`Nhận xét câu ${i + 1}`, `Feedback on question ${i + 1}`)} rows={2} maxLength={2000} defaultValue={a?.comment} /></label>
              </div>
            ) : a?.comment && <p className="mt-4 border-l-4 border-gold pl-4 whitespace-pre-wrap"><span className="block text-sm text-navy-soft">{t("Nhận xét của thầy cô", "Your teacher's feedback")}</span>{a.comment}</p>}
          </li>
        );
      })}
    </ol>
  );
  return (
    <Page
      title={title(attempt.test, lang)}
      intro={`${KIND[attempt.test.kind as TestKind].name}. ${mine ? "" : `${attempt.student.full_name}, `}${t("nộp lúc", "submitted")} ${fmtDate(attempt.submitted_at, lang)}`}
      action={<Link className="btn btn-line" href={mine ? `/tests/${attempt.test_id}` : `/teacher/tests/${attempt.test_id}`}>{t("Về bài kiểm tra", "Back to the test")}</Link>}
    >
      <div className="mb-6 flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-xl bg-navy p-6 text-white">
        {waiting ? (
          <><p className="text-2xl font-extrabold text-gold">{t("Chờ chấm tự luận", "Waiting to be marked")}</p><p>{t(`Còn ${waiting} câu. Điểm tạm tính: ${attempt.score} trên ${attempt.max_score}`, `${waiting} answers left. So far: ${attempt.score} of ${attempt.max_score} points`)}</p></>
        ) : (
          <><p className="text-4xl font-extrabold text-gold">{outOfTen(attempt.score, attempt.max_score)}/10</p><p>{t(`${attempt.score} trên ${attempt.max_score} điểm`, `${attempt.score} of ${attempt.max_score} points`)}</p></>
        )}
      </div>
      {skills.length > 0 && <Section title={t("Kết quả theo kĩ năng", "Results by skill")}><div className="card"><SkillBars scores={skills} /></div></Section>}
      {mine && keys.size === 0 && (
        <p className="mb-5 text-navy-soft">
          {attempt.test.show_answers && attempt.test.closes_at
            ? t(`Đáp án sẽ mở sau ${fmtDate(attempt.test.closes_at, lang)}.`, `Answers open after ${fmtDate(attempt.test.closes_at, lang)}.`)
            : t("Giáo viên không công bố đáp án của bài này.", "Your teacher is not sharing the answers to this test.")}
        </p>
      )}
      {marking ? <ActionForm action={markAttempt.bind(null, id)} submit={t("Lưu điểm", "Save marks")}>{list}</ActionForm> : list}
    </Page>
  );
}
