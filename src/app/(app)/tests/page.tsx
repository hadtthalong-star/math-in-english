import Link from "next/link";
import { SkillBars } from "@/components/skill-bars";
import { Badge, Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { bySkill, KIND, KINDS, type SkillScore, type TestKind } from "@/lib/tests";
import { outOfTen } from "@/lib/types";

type Row = { id: string; title_en: string; title_vi: string; kind: TestKind; duration_minutes: number; max_attempts: number; opens_at: string | null; closes_at: string | null; class_id: string | null; attempts: { id: string; score: number; max_score: number; started_at: string; submitted_at: string | null; marked_at: string | null }[] };

export default async function TestCenter() {
  const user = await requireUser("student");
  const { t, lang } = await getT();
  const supabase = await db();
  const [r1, r2] = await Promise.all([
    supabase.from("tests").select("id, title_en, title_vi, kind, duration_minutes, max_attempts, opens_at, closes_at, class_id, attempts(id, score, max_score, started_at, submitted_at, marked_at)").order("created_at", { ascending: false }),
    supabase.rpc("skill_report", { p_student: user.id }),
  ]);
  const tests = must(r1) as unknown as Row[];
  const skills = bySkill(must(r2) as SkillScore[]);
  const history = tests.flatMap((x) => x.attempts.filter((a) => a.submitted_at).map((a) => ({ ...a, test: x }))).sort((a, b) => b.submitted_at!.localeCompare(a.submitted_at!)).slice(0, 30);
  return (
    <Page title="Test Center" intro={t("Mỗi bài có giới hạn thời gian. Câu trả lời được lưu ngay khi em chọn.", "Each test is timed. Answers are saved as soon as you choose them.")}>
      {skills.length > 0 && <Section title={t("Năng lực của em theo từng kĩ năng", "Your level in each skill")}><div className="card"><SkillBars scores={skills} /></div></Section>}
      {tests.length ? KINDS.filter((k) => tests.some((x) => x.kind === k)).map((k) => (
        <Section key={k} title={KIND[k].name}>
          <p className="-mt-2 mb-3 text-sm text-navy-soft">{t(KIND[k].vi, KIND[k].en)}</p>
          <ul className="grid gap-4 md:grid-cols-2">
            {tests.filter((x) => x.kind === k).map((x) => {
              const sent = x.attempts.filter((a) => a.submitted_at);
              const marks = sent.filter((a) => a.marked_at).map((a) => outOfTen(a.score, a.max_score));
              const running = x.attempts.length > sent.length;
              const early = x.opens_at && Date.parse(x.opens_at) > now();
              const late = x.closes_at && Date.parse(x.closes_at) <= now();
              return (
                <li key={x.id} className="card flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-bold">{title(x, lang)}</h3>
                    {running ? <Badge tone="gold">{t("Đang làm", "In progress")}</Badge>
                      : sent.length > marks.length ? <Badge tone="gold">{t("Chờ thầy cô chấm", "Waiting to be marked")}</Badge>
                      : late ? <Badge>{t("Đã đóng", "Closed")}</Badge>
                      : early ? <Badge>{t("Chưa mở", "Not open yet")}</Badge>
                      : !x.class_id && <Badge>{t("Cả khối", "Whole grade")}</Badge>}
                  </div>
                  <p className="text-sm text-navy-soft">
                    {x.duration_minutes} {t("phút", "minutes")}, {t(`đã làm ${x.attempts.length}/${x.max_attempts} lượt`, `${x.attempts.length} of ${x.max_attempts} attempts used`)}
                    {early && <><br />{t("Mở lúc", "Opens")} {fmtDate(x.opens_at, lang)}</>}
                    {x.closes_at && <><br />{t("Hạn nộp", "Due")} {fmtDate(x.closes_at, lang)}</>}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-3">
                    <span className="text-sm">{marks.length > 0 && <>{t("Cao nhất", "Best")}: <strong>{Math.max(...marks)}/10</strong></>}</span>
                    <Link className="btn btn-sm" href={`/tests/${x.id}`}>{t("Mở bài", "Open test")}</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )) : <Empty>{t("Chưa có bài kiểm tra nào dành cho em.", "No tests have been set for you yet.")}</Empty>}
      {history.length > 0 && (
        <Section title={t("Lịch sử làm bài", "Test history")}>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>{t("Bài", "Test")}</th><th>{t("Loại", "Kind")}</th><th>{t("Điểm", "Mark")}</th><th>{t("Nộp lúc", "Submitted")}</th></tr></thead>
            <tbody>{history.map((a) => <tr key={a.id}><td><Link className="link" href={`/tests/attempt/${a.id}`}>{title(a.test, lang)}</Link></td><td>{KIND[a.test.kind].name}</td><td>{a.marked_at ? <strong>{outOfTen(a.score, a.max_score)}/10</strong> : t("Chờ chấm", "Not marked")}</td><td>{fmtDate(a.submitted_at, lang)}</td></tr>)}</tbody>
          </table></div>
        </Section>
      )}
    </Page>
  );
}
