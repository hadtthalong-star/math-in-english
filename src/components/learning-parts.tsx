import Link from "next/link";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { levelScores, type Overview } from "@/lib/overview";
import type { SkillScore } from "@/lib/tests";
import { MathInline } from "./math-text";
import { SkillBars } from "./skill-bars";
import { Badge, Empty, Section } from "./ui";

/** Word, Sentence and Paragraph level: practice inside lessons beside marked tests. */
export async function Levels({ overview, tests }: { overview: Overview; tests: SkillScore[] }) {
  const { t } = await getT();
  const practice = levelScores(overview);
  if (!practice.length && !tests.length) return <Empty>{t("Chưa có kết quả. Làm câu hỏi trong bài học để xem mức của từng cấp độ.", "No results yet. Answer questions in a lesson to see each level.")}</Empty>;
  return (
    <div className={`grid items-start gap-5 ${practice.length && tests.length ? "lg:grid-cols-2" : ""}`}>
      {practice.length > 0 && <div className="card"><h3 className="mb-4 font-bold">{t("Luyện trong bài học", "Practice in lessons")}</h3><SkillBars scores={practice} /></div>}
      {tests.length > 0 && <div className="card"><h3 className="mb-4 font-bold">{t("Bài kiểm tra (Test Center)", "Tests (Test Center)")}</h3><SkillBars scores={tests} /></div>}
    </div>
  );
}

export async function WordsLearned({ words }: { words: Overview["words"] }) {
  const { t } = await getT();
  return words.learned ? (
    <div className="card">
      <p><strong className="text-3xl font-extrabold tabular-nums">{words.learned}</strong> {t(`từ, từ ${words.lessons} bài đã xong bước Từ vựng`, `words from ${words.lessons} lessons with the Word level finished`)}</p>
      <ul className="mt-4 flex flex-wrap gap-2">{words.recent.map((w, i) => <li key={i}><Link href={`/lessons/${w.lesson_id}?step=words`} className="block rounded-lg border border-line px-3 py-1.5 text-sm hover:border-navy"><strong lang="en"><MathInline text={w.en} /></strong> <span lang="vi" className="text-navy-soft"><MathInline text={w.vi} /></span></Link></li>)}</ul>
    </div>
  ) : <Empty>{t("Chưa có từ nào. Hoàn thành bước Từ vựng của một bài để từ được tính ở đây.", "No words yet. Finish the Word level of a lesson and its words count here.")}</Empty>;
}

/** Steps finished in each lesson. */
export async function LessonProgress({ lessons }: { lessons: Overview["lessons"] }) {
  const { t, lang } = await getT();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-white">
      {lessons.map((l) => (
        <li key={l.id} className="grid items-center gap-x-5 gap-y-2 px-5 py-3 sm:grid-cols-[1fr_9rem_7rem]">
          <span className="min-w-0"><Link className="link" href={`/lessons/${l.id}`}>{title(l, lang)}</Link>{l.last_at && <span className="block text-sm text-navy-soft">{fmtDate(l.last_at, lang)}</span>}</span>
          <span className="text-sm">
            <span className="tabular-nums">{t(`${l.done}/${l.open} bước`, `${l.done} of ${l.open} steps`)}</span>
            <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-navy" style={{ width: `${l.open ? (l.done / l.open) * 100 : 0}%` }} /></span>
          </span>
          <span className="text-sm">{l.completed ? <Badge tone="right">{t("Đã học", "Completed")}</Badge> : null}{l.best !== null && <span className="block">{t("Kiểm tra", "Test")}: <strong>{Number(l.best)}</strong></span>}</span>
        </li>
      ))}
    </ul>
  );
}
export const recentFirst = (lessons: Overview["lessons"]) => lessons.filter((l) => l.last_at).sort((a, b) => b.last_at!.localeCompare(a.last_at!));

export async function LevelsSection(props: Parameters<typeof Levels>[0]) {
  const { t } = await getT();
  return <Section title={t("Kết quả 3 mức độ: Word, Sentence, Paragraph", "Three levels: Word, Sentence, Paragraph")}><Levels {...props} /></Section>;
}
