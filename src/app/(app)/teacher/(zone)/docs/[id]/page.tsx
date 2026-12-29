import Link from "next/link";
import { notFound } from "next/navigation";
import { duplicateDoc, removeOwn, saveDoc } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { MathInline } from "@/components/math-text";
import { DOC_KIND } from "@/components/teach/bits";
import { PlanEditor } from "@/components/teach/plan-editor";
import { SheetEditor } from "@/components/teach/sheet-editor";
import { Star } from "@/components/teach/star";
import { TeachForm } from "@/components/teach/teach-form";
import { Field, Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { aiReady } from "@/lib/ai";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { favourites } from "@/lib/teach/bank";
import { imagePaths, isPlan } from "@/lib/teach/plan";
import type { StoredSpec } from "@/lib/teach/studio";

/** Filling gaps with AI can take minutes. */
export const maxDuration = 300;

export default async function DocPage({ params, searchParams }: PageProps<"/teacher/docs/[id]">) {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: d } = await supabase.from("teacher_docs").select("*").eq("id", id).maybeSingle();
  if (!d) notFound();
  const [urls, stars] = await Promise.all([assetUrls(supabase, imagePaths(d.content)), favourites(supabase)]);
  const plan = isPlan(d.kind);
  const spec = d.spec as StoredSpec;
  return (
    <Page title={d.title} intro={`${t(...DOC_KIND[d.kind])}, ${t("Lớp", "Grade")} ${d.grade}${d.source_label ? `. ${t("Nguồn", "Source")}: ${d.source_label}` : ""}`}>
      {(await searchParams).same === "1" && <p className="mb-6 rounded-xl border border-line bg-white px-5 py-4">{t("Đã có phiếu tạo từ đúng yêu cầu này nên AI không được gọi lại. Muốn có bản khác, hãy đánh dấu “Tạo bản khác” khi gửi yêu cầu.", "A worksheet for this very request exists, so AI was not called again. For another version, tick “Make another version” when you ask.")}</p>}
      {!plan && (d.approved_at
        ? <p className="mb-6 rounded-xl border border-line bg-white px-5 py-4 font-semibold text-[var(--color-right)]">{t("Đã duyệt lúc", "Approved")} {fmtDate(d.approved_at, lang)}. {t("Mọi thay đổi sau đó cần duyệt lại.", "Any later change needs a new approval.")}</p>
        : <p className="mb-6 rounded-xl border border-gold bg-gold-soft px-5 py-4">{t("Phiếu chưa duyệt nên chưa giao được cho lớp. Đọc lại từng câu, rồi bấm “Lưu và duyệt” ở cuối trang.", "Not approved yet, so it cannot be set for a class. Read each question, then choose “Save and approve” at the end of the page.")}</p>)}
      {spec.missing && spec.missing.length > 0 && <details className="mb-6 rounded-xl border border-gold bg-white px-5 py-4"><summary className="font-semibold">{t(`${spec.missing.length} dòng trong bản gốc chưa thấy trong phiếu. Hãy đối chiếu.`, `${spec.missing.length} lines of the original were not found in the worksheet. Compare them.`)}</summary><ul lang="vi" className="mt-3 list-disc space-y-1 pl-6 text-sm">{spec.missing.map((m, i) => <li key={i}><MathInline text={m} /></li>)}</ul></details>}
      {plan && d.ai && <p className="mb-6 rounded-xl border border-gold bg-gold-soft px-5 py-4">{t("Bản nháp do AI soạn. Hãy đọc, kiểm tra công thức và đáp án trước khi dùng.", "Drafted by AI. Read it and check the formulas and answers before you use it.")}</p>}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Link className="btn btn-gold" href={`/teacher/present?doc=${id}`}>{t("Trình chiếu", "Present")}</Link>
        {!plan && d.approved_at && <Link className="btn btn-line" href={`/teacher/assign?doc=${id}`}>{t("Giao cho lớp", "Set for a class")}</Link>}
        {plan && <Link className="btn btn-line" href={`/teacher/docs/${id}/print`}>{t("Bản in", "Print view")}</Link>}
        <ActionForm className="" submit={t("Nhân bản", "Duplicate")} buttonClass="btn btn-line" action={async () => { "use server"; return duplicateDoc(id); }} />
        <Star label on={stars.has(`doc:${id}`)} item={{ kind: "doc", ref: id, title: d.title, detail: `${t(...DOC_KIND[d.kind])}, ${t("Lớp", "Grade")} ${d.grade}`, href: `/teacher/docs/${id}` }} />
        {d.section_id && <Link className="link text-sm" href={`/teacher/view/${d.section_id}`}>{t("Xem bản gốc", "See the original")}</Link>}
      </div>
      {plan && <TeachForm docId={id} />}
      {!plan && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          {([["", t("Bản học sinh", "Student version"), t("Không có đáp án.", "Without answers.")], ["?key=1", "Answer Key", t("Đáp án, lời giải và nguồn từng câu.", "Answers, solutions and the origin of each question.")]] as const).map(([q, name, about]) => (
            <section key={name} className="card space-y-3 py-4 sm:py-4" aria-label={name}>
              <h2 className="font-bold">{name}<span className="block text-sm font-normal text-navy-soft">{about}</span></h2>
              <div className="flex flex-wrap gap-2"><a className="btn btn-line btn-sm" href={`/teacher/docs/${id}/docx${q}`} download>{t("Tải Word", "Download Word")}</a><Link className="btn btn-line btn-sm" href={`/teacher/docs/${id}/print${q}`}>{t("In A4 hoặc lưu PDF", "Print A4 or save as PDF")}</Link></div>
            </section>
          ))}
        </div>
      )}
      {!plan && <p className="mb-6 max-w-prose text-navy-soft">{t("Trình chiếu, bản in, tệp Word và bài giao dùng nội dung đã lưu. Bài đã giao không đổi khi bạn sửa phiếu.", "Slides, print, Word files and class tasks use the saved version. Tasks already set do not change when you edit.")}</p>}
      <ActionForm className="space-y-6" submit={t("Lưu bản của tôi", "Save my copy")} also={plan ? undefined : { name: "approve", label: t("Lưu và duyệt", "Save and approve") }} action={async (data) => { "use server"; return saveDoc(id, data); }}>
        <Field label={t("Tên", "Title")}><input className="field" name="title" required maxLength={300} defaultValue={d.title} /></Field>
        {plan ? <PlanEditor key={d.updated_at} id={id} initial={d.content.parts} urls={urls} ai={aiReady()} /> : <SheetEditor key={d.updated_at} initial={d.content} urls={urls} ai={aiReady()} />}
      </ActionForm>
      <ActionForm className="mt-8" submit={t("Xóa bản này", "Delete this copy")} buttonClass="btn btn-danger" confirm={t("Xóa bản này? Không thể hoàn tác. Bài đã giao và nhật ký dạy học vẫn được giữ.", "Delete this copy? This cannot be undone. Tasks already set and teaching records are kept.")} action={async () => { "use server"; return removeOwn("teacher_docs", id); }} />
    </Page>
  );
}
