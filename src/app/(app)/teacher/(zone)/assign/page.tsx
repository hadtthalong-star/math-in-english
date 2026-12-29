import Link from "next/link";
import { notFound } from "next/navigation";
import { assignTask } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { ClassOptions } from "@/components/teach/teach-form";
import { Field, Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { outlines } from "@/lib/lesson/load";
import { STEP_LABEL } from "@/lib/lesson/steps";
import { db } from "@/lib/supabase/server";

export default async function Assign({ searchParams }: PageProps<"/teacher/assign">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await db();
  const [lesson, doc] = await Promise.all([
    typeof sp.lesson === "string" ? supabase.from("lessons").select("id, title_en, published").eq("id", sp.lesson).maybeSingle().then((r) => r.data) : null,
    typeof sp.doc === "string" ? supabase.from("teacher_docs").select("id, title, approved_at").eq("id", sp.doc).eq("kind", "worksheet").maybeSingle().then((r) => r.data) : null,
  ]);
  if (!lesson && !doc) notFound();
  if (doc && !doc.approved_at) return (
    <Page title={t("Giao nhiệm vụ cho lớp", "Set a task for a class")} intro={doc.title}>
      <p className="mb-6 max-w-prose rounded-xl border border-gold bg-gold-soft px-5 py-4">{t("Phiếu này chưa được duyệt. Hãy mở phiếu, kiểm tra từng câu rồi bấm “Lưu và duyệt”.", "This worksheet is not approved yet. Open it, check each question and choose “Save and approve”.")}</p>
      <Link className="btn" href={`/teacher/docs/${doc.id}`}>{t("Mở phiếu", "Open the worksheet")}</Link>
    </Page>
  );
  const open = lesson ? ((await outlines(supabase, [lesson.id])).get(lesson.id)?.open ?? []) : [];
  return (
    <Page title={t("Giao nhiệm vụ cho lớp", "Set a task for a class")} intro={lesson?.title_en ?? doc!.title}>
      <div className="card max-w-xl">
        <ActionForm action={assignTask} submit={t("Giao nhiệm vụ", "Set the task")}>
          {lesson ? <input type="hidden" name="lesson_id" value={lesson.id} /> : <input type="hidden" name="doc_id" value={doc!.id} />}
          <ClassOptions required value={typeof sp.class === "string" ? sp.class : ""} />
          {lesson && (
            <Field label={t("Phần cần làm", "What to do")}>
              <select className="field" name="step" defaultValue=""><option value="">{t("Cả bài học", "The whole lesson")}</option>{open.map((s) => <option key={s} value={s}>{t(...STEP_LABEL[s])}</option>)}</select>
            </Field>
          )}
          <Field label={t("Hạn hoàn thành", "Due")} hint={t("Để trống nếu không có hạn. Học sinh vẫn làm được sau hạn, và bài được ghi là nộp muộn.", "Leave empty for no deadline. Work done later is accepted and marked late.")}><input className="field" type="datetime-local" name="due_at" /></Field>
          <Field label={t("Lời nhắn cho học sinh", "Note to students")}><textarea className="field" name="note" rows={3} maxLength={2000} /></Field>
        </ActionForm>
      </div>
      <Link className="link mt-6 inline-block" href={lesson ? `/lessons/${lesson.id}` : `/teacher/docs/${doc!.id}`}>{t("Quay lại", "Back")}</Link>
    </Page>
  );
}
