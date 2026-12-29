import Link from "next/link";
import { notFound } from "next/navigation";
import { saveLesson } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { MathArea, VocabEditor } from "@/components/editors";
import { Check, DeleteButton, MathHelp, Titles } from "@/components/form-bits";
import { TopicSelect } from "@/components/topic-select";
import { Field, Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export default async function LessonEditor({ params }: PageProps<"/teacher/lessons/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  const isNew = id === "new";
  const { data: lesson } = isNew
    ? { data: null }
    : await (await db()).from("lessons").select("*, vocabulary(term_en, ipa, meaning_vi, example_en)").eq("id", id).is("vocabulary.section_id", null).order("position", { referencedTable: "vocabulary" }).maybeSingle();
  if (!isNew && (!lesson || (lesson.created_by !== user.id && user.role !== "admin"))) notFound();
  return (
    <Page title={isNew ? t("Soạn bài học", "Write a lesson") : t("Sửa bài học", "Edit lesson")} action={!isNew && <span className="flex flex-wrap gap-2"><Link className="btn btn-line" href={`/teacher/lessons/${id}/activities`}>{t("Hoạt động học tập", "Activities")}</Link><Link className="btn btn-line" href={`/lessons/${id}`}>{t("Xem bài học", "View lesson")}</Link></span>}>
      <div className="card">
        <ActionForm action={saveLesson} submit={t("Lưu bài học", "Save lesson")} className="space-y-5">
          <input type="hidden" name="id" value={isNew ? "" : id} />
          <TopicSelect value={lesson?.topic_id} />
          <Titles row={lesson} />
          <MathHelp />
          <div className="grid gap-5 lg:grid-cols-2">
            <MathArea name="content_en" lang="en" rows={14} label={t("Nội dung tiếng Anh", "English content")} defaultValue={lesson?.content_en} />
            <MathArea name="content_vi" lang="vi" rows={14} label={t("Nội dung tiếng Việt", "Vietnamese content")} defaultValue={lesson?.content_vi} />
          </div>
          <VocabEditor initial={lesson?.vocabulary ?? []} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Liên kết video (không bắt buộc)", "Video link (optional)")}><input className="field" type="url" name="video_url" placeholder="https://" defaultValue={lesson?.video_url ?? ""} /></Field>
            <Field label={t("Thứ tự trong chủ đề", "Order within the topic")}><input className="field" type="number" min={0} max={999} name="position" required defaultValue={lesson?.position ?? 1} /></Field>
          </div>
          <Check name="published" label={t("Công bố cho học sinh", "Publish to students")} checked={lesson?.published} />
        </ActionForm>
        {!isNew && <DeleteButton table="lessons" id={id} what={t("bài học", "lesson")} />}
      </div>
    </Page>
  );
}
