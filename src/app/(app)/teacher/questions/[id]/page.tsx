import Link from "next/link";
import { notFound } from "next/navigation";
import { saveQuestion } from "@/actions/teach";
import { ActionForm } from "@/components/action-form";
import { AnswerEditor, MathArea } from "@/components/editors";
import { Check, DeleteButton, MathHelp } from "@/components/form-bits";
import { TopicLesson } from "@/components/scope";
import { Field, Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { scopes } from "@/lib/teach/test-bank";

export default async function QuestionEditor({ params }: PageProps<"/teacher/questions/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const isNew = id === "new";
  const { data } = isNew ? { data: null } : await (await db()).from("questions").select("*, key:question_keys(*)").eq("id", id).maybeSingle();
  if (!isNew && (!data || (data.created_by !== user.id && user.role !== "admin"))) notFound();
  return (
    <Page title={isNew ? t("Thêm câu hỏi", "Add a question") : t("Sửa câu hỏi", "Edit question")} action={<Link className="btn btn-line" href="/teacher/questions">{t("Về ngân hàng câu hỏi", "Back to the bank")}</Link>}>
      <div className="card">
        <ActionForm action={saveQuestion} submit={t("Lưu câu hỏi", "Save question")} className="space-y-5">
          <input type="hidden" name="id" value={isNew ? "" : id} />
          <TopicLesson scope={await scopes(await db(), lang)} topic={data?.topic_id ?? ""} lesson={data?.lesson_id ?? ""} />
          {data?.source_label && <p className="text-sm text-navy-soft">{t("Lấy từ bản gốc", "Taken from the original")}: {data.source_label}. {t("Sửa ở đây không làm đổi học liệu gốc.", "Editing here does not change the original.")}{data.prompt_en.includes("[[image:") && t(" Giữ nguyên dòng [[image:…]] để giữ hình.", " Keep the line [[image:…]] to keep the picture.")}</p>}
          <MathHelp />
          <div className="grid gap-5 lg:grid-cols-2">
            <MathArea name="prompt_en" lang="en" required label={t("Đề bài tiếng Anh", "English prompt")} defaultValue={data?.prompt_en} />
            <MathArea name="prompt_vi" lang="vi" label={t("Đề bài tiếng Việt", "Vietnamese prompt")} defaultValue={data?.prompt_vi} />
          </div>
          <AnswerEditor type={data?.type ?? "mcq"} options={data?.options ?? []} answer={data?.key?.answer ?? ""} skill={data?.skill ?? "math"} unit={data?.unit ?? ""} />
          <div className="grid gap-5 lg:grid-cols-2">
            <MathArea name="explanation_en" lang="en" label={t("Giải thích tiếng Anh", "English explanation")} defaultValue={data?.key?.explanation_en} />
            <MathArea name="explanation_vi" lang="vi" label={t("Giải thích tiếng Việt", "Vietnamese explanation")} defaultValue={data?.key?.explanation_vi} />
          </div>
          <div className="max-w-xs">
            <Field label={t("Mức độ", "Difficulty")}>
              <select className="field" name="difficulty" defaultValue={data?.difficulty ?? 1}>
                <option value={1}>{t("1 – Nhận biết", "1 – Basic")}</option><option value={2}>{t("2 – Thông hiểu", "2 – Intermediate")}</option><option value={3}>{t("3 – Vận dụng", "3 – Challenging")}</option>
              </select>
            </Field>
          </div>
          <Check name="practice" label={t("Mở cho học sinh luyện tập (các em xem được đáp án)", "Open for student practice (students can see the answer)")} checked={data?.practice} />
          {!isNew && <p className="text-sm text-navy-soft">{t("Bài đã nộp giữ nguyên điểm khi câu hỏi được sửa.", "Tests already submitted keep their marks when you edit a question.")}</p>}
        </ActionForm>
        {!isNew && <DeleteButton table="questions" id={id} what={t("câu hỏi", "question")} />}
      </div>
    </Page>
  );
}
