import Link from "next/link";
import { PracticeList } from "@/components/practice";
import { Empty, GradeTabs, Page, pickGrade } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { title } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths } from "@/lib/teach/plan";
import type { Question } from "@/lib/types";

export default async function PracticePage({ searchParams }: PageProps<"/practice">) {
  const user = await requireUser("student");
  const { t, lang } = await getT();
  const query = await searchParams;
  const grade = pickGrade(query.grade, user.grade);
  const supabase = await db();
  const topics = must(await supabase.from("topics").select("id, title_en, title_vi").eq("grade", grade).order("position"));
  const topic = topics.find((x) => x.id === query.topic) ?? topics[0];
  const questions = topic
    ? (must(await supabase.from("questions").select("*").eq("practice", true).eq("topic_id", topic.id).order("difficulty").order("id")) as Question[])
    : [];
  const solved = must(await supabase.from("practice_answers").select("question_id").eq("correct", true)).map((x) => x.question_id);
  return (
    <Page title={t("Luyện tập", "Practice")} intro={t("Không tính giờ, không tính điểm. Làm sai thì xem giải thích rồi thử lại.", "No clock and no marks. If you miss one, read the explanation and try again.")}>
      <GradeTabs current={grade} base="/practice" label={t("Lớp", "Grade")} />
      <nav aria-label={t("Chủ đề", "Topics")} className="mb-6 flex flex-wrap gap-x-6 gap-y-2">
        {topics.map((x) => (
          <Link key={x.id} href={`/practice?grade=${grade}&topic=${x.id}`} aria-current={x.id === topic?.id ? "page" : undefined} className={x.id === topic?.id ? "border-b-3 border-gold font-bold" : "text-navy-soft hover:text-navy"}>
            {title(x, lang)}
          </Link>
        ))}
      </nav>
      {questions.length ? <PracticeList key={topic.id} questions={questions} solved={solved} urls={await assetUrls(supabase, imagePaths(questions.map((q) => q.prompt_en)))} /> : <Empty>{t("Chủ đề này chưa có câu hỏi luyện tập.", "This topic has no practice questions yet.")}</Empty>}
    </Page>
  );
}
