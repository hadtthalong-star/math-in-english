import { Empty, GradeTabs, Page, pickGrade } from "@/components/ui";
import { WordList } from "@/components/word-list";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export default async function Glossary({ searchParams }: PageProps<"/glossary">) {
  const user = await requireUser();
  const { t } = await getT();
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 60) : "";
  const grade = pickGrade(query.grade, user.grade);
  let request = (await db())
    .from("vocabulary")
    .select("*, lesson:lessons!inner(topic:topics!inner(grade))")
    .order("term_en")
    .limit(200);
  // A search looks through every grade. Quotes keep , and ) from ending the filter value.
  const pattern = `"%${q.replace(/[\\%_"]/g, "")}%"`;
  request = q ? request.or(`term_en.ilike.${pattern},meaning_vi.ilike.${pattern}`) : request.eq("lesson.topic.grade", grade);
  const words = must(await request);
  return (
    <Page title={t("Từ vựng Toán", "Maths glossary")} intro={t("Tìm bằng tiếng Anh hoặc tiếng Việt, bấm Nghe để luyện phát âm.", "Search in English or Vietnamese, and press Listen to practise pronunciation.")}>
      <form className="mb-5 flex gap-2" role="search">
        <input className="field max-w-md" type="search" name="q" defaultValue={q} aria-label={t("Tìm từ", "Search words")} placeholder={t("Ví dụ: hypotenuse, phân số", "Example: hypotenuse, phân số")} />
        <button className="btn">{t("Tìm", "Search")}</button>
      </form>
      <GradeTabs current={q ? 0 : grade} base="/glossary" label={t("Lớp", "Grade")} />
      {words.length ? <WordList words={words} /> : (
        <Empty>{q ? t("Không có từ nào khớp. Hãy thử từ khác.", "No words match. Try another word.") : t("Khối này chưa có từ vựng.", "This grade has no words yet.")}</Empty>
      )}
    </Page>
  );
}
