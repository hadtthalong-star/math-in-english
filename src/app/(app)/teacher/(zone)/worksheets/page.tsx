import Link from "next/link";
import { newDoc } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { GradeSelect } from "@/components/form-bits";
import { DOC_COLUMNS, type DocRow } from "@/components/teach/bits";
import { DocList } from "@/components/teach/doc-list";
import { LessonChooser, type LessonOption } from "@/components/teach/lesson-chooser";
import { Rich } from "@/components/teach/rich";
import { StudioForm } from "@/components/teach/studio-form";
import { Empty, Field, Page, pickGrade, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { favourites, lessonKey, nameOf, sections } from "@/lib/teach/bank";
import { lessonFor } from "@/lib/teach/docs";
import { imagePaths, toPieces } from "@/lib/teach/plan";
import { levelOf } from "@/lib/teach/studio";
import { approvedExercises } from "@/lib/teach/studio-load";

/** A long worksheet can take AI several minutes. */
export const maxDuration = 300;

export default async function Worksheets({ searchParams }: PageProps<"/teacher/worksheets">) {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const supabase = await db();
  const sp = await searchParams;
  const grade = pickGrade(sp.grade, null), key = typeof sp.lesson === "string" && sp.lesson.startsWith(`${grade}.`) ? sp.lesson : "";
  const [heads, lesson, docs, stars] = await Promise.all([
    sections(supabase, ["objective", "vocabulary", "worked_examples", "worksheet"], 0, false),
    key ? lessonFor({ supabase, t }, key, true) : null,
    supabase.from("teacher_docs").select(DOC_COLUMNS).eq("owner_id", user.id).eq("kind", "worksheet").order("updated_at", { ascending: false }).limit(100).then((r) => must(r) as DocRow[]),
    favourites(supabase),
  ]);
  const lessons = new Map<string, LessonOption>();
  for (const s of heads) {
    const k = lessonKey(s), was = lessons.get(k);
    lessons.set(k, { key: k, grade: s.grade, chapter: s.chapter_no ?? 0, name: `${s.lesson_no ? `${t("Bài", "Lesson")} ${s.lesson_no}. ` : ""}${s.lesson_title || nameOf(s)}`, ready: was?.ready || s.status === "approved" });
  }
  const { questions, noKey } = lesson ? await approvedExercises(supabase, lesson.list) : { questions: [], noKey: false };
  const urls = await assetUrls(supabase, imagePaths(questions));
  const goals = [...new Set((lesson?.list ?? []).filter((s) => s.kind === "objective").flatMap((s) => toPieces(s.blocks, s.fixes).flatMap((p) => ("text" in p ? p.text : p.rows.flat().join("\n")).split("\n"))).map((l) => l.replace(/^- |\*\*/g, "").trim()).filter((l) => l.length > 8 && l.length <= 500))].slice(0, 12);
  return (
    <Page title="AI Worksheet Studio" intro={t("Tạo phiếu bài tập từ học liệu đã duyệt. Thầy cô sửa, thêm công thức và hình, duyệt rồi mới giao, in hoặc xuất Word, PDF.", "Make worksheets from approved material. Edit them, add formulas and figures, approve them, then set, print or export them.")}>
      <Section title={t("1. Chọn bài học", "1. Choose a lesson")}><div className="card"><LessonChooser lessons={[...lessons.values()]} grade={grade} lesson={key} /></div></Section>
      <div className="mb-10">
        <StudioForm key={key || grade} grade={grade} lesson={key} goals={goals} noKey={noKey} ready={Boolean(lesson)} ai={aiReady()} exercises={questions.map((q) => ({ key: q.key!, label: q.label!, level: levelOf(q.prompt), answered: Boolean(q.answer), vi: Boolean(q.prompt_vi), view: <span lang="en" className="block text-sm"><Rich text={q.prompt} urls={urls} /></span> }))} />
        {key && !lesson && <Link className="link mt-3 inline-block" href="/teacher/materials">{t("Mở mục Học liệu để duyệt", "Open Materials to review")}</Link>}
      </div>
      <div className="grid gap-x-8 lg:grid-cols-[1fr_20rem]">
        <Section title={t("Phiếu của tôi", "My worksheets")}>{docs.length ? <DocList docs={docs} stars={stars} /> : <Empty>{t("Chưa có phiếu nào.", "No worksheets yet.")}</Empty>}</Section>
        <Section title={t("Phiếu trống", "Blank worksheet")}><div className="card"><ActionForm action={newDoc} submit={t("Tạo phiếu trống", "Create a blank worksheet")}><input type="hidden" name="kind" value="worksheet" /><Field label={t("Tên phiếu", "Title")}><input className="field" name="title" required maxLength={300} /></Field><GradeSelect /></ActionForm></div></Section>
      </div>
    </Page>
  );
}
