import Link from "next/link";
import { Empty, GradeTabs, Page, pickGrade, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import type { Kind } from "@/lib/import/types";
import { KIND_LABEL } from "@/lib/materials";
import { db } from "@/lib/supabase/server";

type Row = { id: string; kind: Kind; title: string; chapter_no: number; chapter_title: string; lesson_no: number | null; lesson_title: string; lesson_id: string | null };

export default async function Library({ searchParams }: PageProps<"/materials">) {
  const user = await requireUser();
  const { t } = await getT();
  const grade = pickGrade((await searchParams).grade, user.grade);
  const rows = must(
    await (await db()).from("material_sections").select("id, kind, title, chapter_no, chapter_title, lesson_no, lesson_title, lesson_id")
      .eq("grade", grade).eq("published", true).order("chapter_no").order("lesson_no", { nullsFirst: false }).order("source_id").order("position"),
  ) as Row[];
  return (
    <Page
      title={t("Học liệu", "Materials")}
      intro={t("Từ vựng, mẫu câu, ví dụ, phiếu bài tập và dự án theo từng bài.", "Vocabulary, expressions, examples, worksheets and projects for each lesson.")}
      action={user.role !== "student" && <Link className="btn btn-line" href="/teacher/materials">{t("Nhập và duyệt học liệu", "Import and review")}</Link>}
    >
      <GradeTabs current={grade} base="/materials" label={t("Lớp", "Grade")} />
      {rows.length === 0 && <Empty>{t("Khối này chưa có học liệu nào được xuất bản.", "No materials have been published for this grade yet.")}</Empty>}
      {[...Map.groupBy(rows, (r) => r.chapter_no)].map(([no, chapter]) => (
        <Section key={no} title={`${t("Chương", "Chapter")} ${no}. ${chapter[0].chapter_title}`}>
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {[...Map.groupBy(chapter, (r) => r.lesson_no ?? 0)].map(([lesson, list]) => (
              <li key={lesson} className="px-5 py-4">
                {lesson > 0 && (
                  <h3 lang="en" className="mb-2 font-semibold">
                    {list[0].lesson_id ? <Link className="link" href={`/lessons/${list[0].lesson_id}`}>Lesson {lesson}. {list[0].lesson_title}</Link> : `Lesson ${lesson}. ${list[0].lesson_title}`}
                  </h3>
                )}
                <ul className="flex flex-wrap gap-2">
                  {list.map((r) => (
                    <li key={r.id}><Link className="btn btn-line btn-sm" href={`/materials/${r.id}`}>{t(...KIND_LABEL[r.kind])}{!lesson && !["answer_key"].includes(r.kind) && `: ${r.title}`}</Link></li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </Page>
  );
}
