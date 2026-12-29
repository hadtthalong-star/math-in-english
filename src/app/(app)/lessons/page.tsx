import Link from "next/link";
import { Badge, Empty, GradeTabs, Page, pickGrade } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { title, viTitle } from "@/lib/lang";
import { outlines } from "@/lib/lesson/load";
import { db } from "@/lib/supabase/server";

/** Grade -> chapter -> lesson. */
export default async function Lessons({ searchParams }: PageProps<"/lessons">) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const query = await searchParams;
  const grade = pickGrade(query.grade, user.grade);
  const supabase = await db();
  const staff = user.role !== "student";
  const all = must(
    await supabase
      .from("topics")
      .select("id, title_en, title_vi, lessons(id, title_en, title_vi, position, published)")
      .eq("grade", grade)
      .order("position")
      .order("position", { referencedTable: "lessons" }),
  );
  // Students only see chapters they can study.
  const chapters = staff ? all : all.filter((c) => c.lessons.length);
  const finished = new Set(staff ? [] : must(await supabase.from("lesson_progress").select("lesson_id").eq("student_id", user.id)).map((d) => d.lesson_id));
  const chapter = chapters.find((c) => c.id === query.chapter) ?? chapters.find((c) => c.lessons.some((l) => !finished.has(l.id))) ?? chapters[0];
  const outline = staff ? new Map() : await outlines(supabase, chapter?.lessons.map((l) => l.id) ?? []);
  return (
    <Page
      title={t("Bài học", "Lessons")}
      intro={t("Chọn lớp, chương rồi chọn bài.", "Choose a grade, a chapter, then a lesson.")}
      action={staff && <Link href="/teacher/lessons/new" className="btn btn-gold">{t("Soạn bài học", "Write a lesson")}</Link>}
    >
      <GradeTabs current={grade} base="/lessons" label={t("Lớp", "Grade")} />
      {!chapter ? <Empty>{t("Khối này chưa có chủ đề nào.", "This grade has no topics yet.")}</Empty> : (
        <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
          <nav aria-label={t("Chương", "Chapters")}>
            <ul className="space-y-2">
              {chapters.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/lessons?grade=${grade}&chapter=${c.id}`} aria-current={c.id === chapter.id ? "page" : undefined}
                    className={`block rounded-lg border px-4 py-3 ${c.id === chapter.id ? "border-navy bg-navy text-white" : "border-line bg-white hover:border-navy"}`}
                  >
                    <span className="block font-semibold">{title(c, lang)}</span>
                    <span className={`text-sm ${c.id === chapter.id ? "text-white/80" : "text-navy-soft"}`}>
                      {staff ? t(`${c.lessons.length} bài`, `${c.lessons.length} lessons`) : t(`Đã học ${c.lessons.filter((l) => finished.has(l.id)).length}/${c.lessons.length} bài`, `${c.lessons.filter((l) => finished.has(l.id)).length} of ${c.lessons.length} lessons completed`)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <section className="min-w-0">
            <h2 className="mb-3 text-lg font-bold">{title(chapter, lang)}</h2>
            {chapter.lessons.length ? (
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {chapter.lessons.map((l) => {
                  const o = outline.get(l.id);
                  const n = o?.open.filter((s: string) => o.done.includes(s)).length;
                  return (
                    <li key={l.id}>
                      <Link href={`/lessons/${l.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-mist">
                        <span>
                          <span lang="en" className="block font-semibold">{l.title_en}</span>
                          {viTitle(l) && <span lang="vi" className="block text-sm text-navy-soft">{l.title_vi}</span>}
                        </span>
                        {!l.published ? <Badge>{t("Bản nháp", "Draft")}</Badge> : finished.has(l.id) ? <Badge tone="right">{t("Đã học", "Completed")}</Badge> : o && <Badge tone={n ? "gold" : "plain"}>{t(`${n}/${o.open.length} bước`, `${n} of ${o.open.length} steps`)}</Badge>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <Empty>{t("Chưa có bài học trong chương này.", "No lessons in this chapter yet.")}</Empty>}
          </section>
        </div>
      )}
    </Page>
  );
}
