import Link from "next/link";
import { notFound } from "next/navigation";
import { approveOriginal, buildSource } from "@/actions/activities";
import { applyCorrections, deleteSource, saveRights, sectionsDo, settleFlags } from "@/actions/materials";
import { ActionForm } from "@/components/action-form";
import { MathInline } from "@/components/math-text";
import { ReviewBadge, RightsBadge, SourceBadge } from "@/components/material-badges";
import { MaterialRun } from "@/components/material-upload";
import { Badge, Field, Page, Section, Stat } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { errorText } from "@/lib/errors";
import { getT } from "@/lib/i18n";
import { correctionsFor, pending, pieceText, type OpenFlag } from "@/lib/import/corrections";
import type { Fixes } from "@/lib/import/text";
import type { Kind } from "@/lib/import/types";
import { fmtDate } from "@/lib/lang";
import { flagText, KIND_LABEL, place, type FlagRow } from "@/lib/materials";
import { db } from "@/lib/supabase/server";

export const maxDuration = 300;

type Row = { id: string; kind: Kind; chapter_no: number | null; chapter_title: string; lesson_no: number | null; lesson_title: string; title: string; page: number | null; status: string; published: boolean; at_from: string; fixes: Fixes; flags: { id: string; level: string; code: string; at: string }[] };

export default async function Source({ params, searchParams }: PageProps<"/teacher/materials/[id]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id } = await params;
  const { same } = await searchParams;
  const supabase = await db();
  const { data: source } = await supabase.from("material_sources").select("*, uploader:profiles!uploaded_by(full_name), confirmer:profiles!rights_by(full_name)").eq("id", id).maybeSingle();
  if (!source) notFound();
  const rows = must(
    await supabase.from("material_sections")
      .select("id, kind, chapter_no, chapter_title, lesson_no, lesson_title, title, page, status, published, at_from, fixes, flags:material_flags(id, level, code, at)")
      .eq("source_id", id).is("flags.resolved_at", null).order("position"),
  ) as Row[];
  const loose = must(await supabase.from("material_flags").select("id, code, level, at, detail, resolved_at").eq("source_id", id).is("section_id", null).is("resolved_at", null).order("created_at")) as FlagRow[];
  const mine = user.role === "admin" || source.uploaded_by === user.id;
  const errors = (r: Row) => r.flags.filter((f) => f.level === "error").length;
  const waiting = rows.filter((r) => r.status === "approved" && !r.published && !errors(r));

  const prepared = correctionsFor(source.sha256);
  const todo = prepared && pending(prepared, rows, rows.flatMap((r): OpenFlag[] => r.flags.map((f) => ({ ...f, section_id: r.id }))));
  const left = todo ? todo.fixes.length + todo.place.length + todo.flags.length : 0;
  const live = rows.some((r) => r.published);

  const chapters = new Map<string, { title: string; lessons: Map<string, { title: string; rows: Row[] }> }>();
  for (const r of rows) {
    const key = String(r.chapter_no ?? 0);
    if (!chapters.has(key)) chapters.set(key, { title: r.chapter_no ? `${t("Chương", "Chapter")} ${r.chapter_no}. ${r.chapter_title}` : t("Chưa xác định chương", "Chapter not identified"), lessons: new Map() });
    const { lessons } = chapters.get(key)!;
    const lk = String(r.lesson_no ?? 0);
    if (!lessons.has(lk)) lessons.set(lk, { title: r.lesson_no ? `${t("Bài", "Lesson")} ${r.lesson_no}. ${r.lesson_title}` : t("Dùng chung cả chương", "For the whole chapter"), rows: [] });
    lessons.get(lk)!.rows.push(r);
  }
  const sorted = [...chapters].sort(([a], [b]) => Number(a) - Number(b));

  return (
    <Page
      title={source.title}
      intro={`${source.file_name}, ${t("lớp", "grade")} ${source.grade}, ${t("tải lên bởi", "uploaded by")} ${source.uploader?.full_name ?? "–"}, ${fmtDate(source.created_at, lang)}`}
      action={<Link className="btn btn-line" href="/teacher/materials">{t("Về danh sách", "Back to all files")}</Link>}
    >
      {same && <p role="status" className="card mb-6 border-gold bg-gold-soft font-semibold">{same === "pdf" ? t("Đã gắn bản PDF vào tài liệu này. Mở một mục để đối chiếu đúng trang.", "The PDF copy is attached. Open a section to compare it with the right page.") : t("Tệp này đã được nhập trước đó, nên không xử lý lại.", "This file was imported before, so it was not processed again.")}</p>}
      <p className="mb-6 flex flex-wrap gap-2"><SourceBadge status={source.status} t={t} /><RightsBadge rights={source.rights} t={t} /></p>

      {source.status !== "ready" && (
        <div className="card mb-9 space-y-3">
          {source.error && <p className="font-semibold text-wrong">{errorText({ message: source.error }, t)}</p>}
          <p>{t("Nội dung của tệp chưa được trích xuất xong.", "This file has not been fully extracted.")}</p>
          {mine && <MaterialRun id={id} label={t("Tiếp tục", "Continue")} />}
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="mb-9 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat value={rows.length} label={t("mục trích xuất", "sections")} />
            <Stat value={rows.filter((r) => errors(r)).length} label={t("mục còn lỗi", "sections with errors")} />
            <Stat value={rows.filter((r) => r.status === "approved").length} label={t("mục đã duyệt", "approved")} />
            <Stat value={rows.filter((r) => r.published).length} label={t("mục đã xuất bản", "published")} />
          </div>
          {mine && waiting.length > 0 && (
            <div className="card mb-9">
              {source.rights === "permitted" ? (
                <ActionForm action={sectionsDo.bind(null, "publish", waiting.map((r) => r.id))} buttonClass="btn btn-gold" submit={t(`Xuất bản ${waiting.length} mục đã duyệt`, `Publish ${waiting.length} approved sections`)} />
              ) : (
                <p>{t(`${waiting.length} mục đã duyệt đang chờ quản trị viên xác nhận quyền sử dụng tài liệu.`, `${waiting.length} approved sections are waiting for an administrator to confirm permission to use this material.`)}</p>
              )}
            </div>
          )}
        </>
      )}

      {prepared && todo && rows.length > 0 && (
        <Section title={t(`Đính chính đã đối chiếu với PDF (${prepared.fixes.length - todo.fixes.length}/${prepared.fixes.length} đã áp dụng)`, `Corrections checked against the PDF (${prepared.fixes.length - todo.fixes.length} of ${prepared.fixes.length} applied)`)}>
          <div className="card space-y-4">
            <p className="max-w-prose">{t("AI đã so tệp Word với PDF và giải lại các bài để tìm lỗi. Bản gốc được giữ nguyên, bản sửa hiện bên cạnh. Mục được sửa trở về trạng thái chờ duyệt; chỗ thầy cô đã tự sửa không bị thay.", "AI compared the Word file with the PDF and worked the exercises again to find mistakes. The original is kept and the correction is shown beside it. Corrected sections wait for approval again; your own corrections are not replaced.")}</p>
            <details>
              <summary className="cursor-pointer font-semibold">{t(`Xem ${prepared.fixes.length + prepared.place.length} thay đổi`, `See ${prepared.fixes.length + prepared.place.length} changes`)}</summary>
              <ul className="mt-3 divide-y divide-line">
                {prepared.fixes.map((f) => (
                  <li key={f.at} className="space-y-1 py-3 wrap-anywhere">
                    <Badge tone={f.why ? "gold" : "plain"}>{f.why ? t("Bản gốc sai", "Mistake in the original") : t("Chữ bị hỏng, gõ lại theo PDF", "Damaged text, restored from the PDF")}</Badge>
                    {f.swap.map(([from, to]) => <p key={from} lang="en"><del className="text-navy-soft"><MathInline text={pieceText(from)} /></del> → <strong className="font-semibold">{to ? <MathInline text={pieceText(to)} /> : t("(bỏ dòng này)", "(line removed)")}</strong></p>)}
                    {f.why && <p className="text-sm"><MathInline text={t(...f.why)} /></p>}
                  </li>
                ))}
                {prepared.place.map((p) => <li key={p.from} className="py-3">{t(`Xếp một mục vào Chương ${p.chapter}${p.lesson ? `, Bài ${p.lesson}` : ""}`, `Place one section in Chapter ${p.chapter}${p.lesson ? `, Lesson ${p.lesson}` : ""}`)}: {t(...p.why)}</li>)}
              </ul>
            </details>
            {prepared.ask.length > 0 && <div><p className="font-semibold">{t("Cần thầy cô quyết định", "For you to decide")}</p><ul className="list-disc space-y-1 pl-6">{prepared.ask.map((a) => <li key={a[1]}><MathInline text={t(...a)} /></li>)}</ul></div>}
            {mine && left > 0 && <ActionForm action={applyCorrections.bind(null, id)} buttonClass="btn btn-gold" submit={t("Áp dụng đính chính", "Apply the corrections")} />}
          </div>
        </Section>
      )}

      {mine && live && (
        <Section title={t("Chuẩn bị hoạt động cho mọi bài", "Prepare activities for every lesson")}>
          <div className="card space-y-4">
            <p className="max-w-prose">{t("Tạo câu hỏi nháp cho tất cả bài đã xuất bản của tài liệu này. Câu đã duyệt được giữ nguyên. Sau khi xem lại, thầy cô có thể duyệt một lần các câu có đáp án gốc; câu dùng đáp án nháp do AI soạn được duyệt ở từng bài.", "Builds draft questions for every published lesson of this file. Approved questions are kept. After checking, you can approve all questions with an original answer at once; answers drafted by AI are approved in each lesson.")}</p>
            <div className="flex flex-wrap gap-4">
              <ActionForm className="" action={buildSource.bind(null, id)} buttonClass="btn btn-gold" submit={t("Tạo hoạt động cho mọi bài", "Build all activities")} />
              <ActionForm className="" action={approveOriginal.bind(null, id)} buttonClass="btn btn-line" submit={t("Duyệt các câu có đáp án gốc", "Approve questions with original answers")} confirm={t("Thầy cô đã xem các câu nháp? Học sinh sẽ thấy ngay các câu được duyệt.", "Have you checked the drafts? Students see approved questions at once.")} />
            </div>
          </div>
        </Section>
      )}

      <Section title={t("Quyền sử dụng", "Permission to use")}>
        <div className="card space-y-4">
          {source.cover && (
            <details><summary className="cursor-pointer font-semibold">{t("Trang bìa của tài liệu", "Cover page")}</summary><p className="mt-2 text-sm whitespace-pre-line text-navy-soft">{source.cover}</p></details>
          )}
          {source.rights_note && <p className="wrap-anywhere">{t("Căn cứ", "Basis")}: {source.rights_note} <span className="text-sm text-navy-soft">({source.confirmer?.full_name}, {fmtDate(source.rights_at, lang)})</span></p>}
          {user.role === "admin" ? (
            <ActionForm key={`${source.rights}${source.rights_at}`} action={saveRights.bind(null, id)} submit={t("Lưu quyền sử dụng", "Save permission")}>
              <Field label={t("Tình trạng", "Status")} hint={t("Khi bỏ xác nhận, mọi mục đã xuất bản từ tài liệu này được gỡ xuống ngay.", "If you withdraw permission, everything published from this file is taken down at once.")}>
                <select className="field" name="rights" defaultValue={source.rights}>
                  <option value="unknown">{t("Chưa xác nhận", "Not confirmed")}</option>
                  <option value="permitted">{t("Được phép sử dụng", "Allowed")}</option>
                  <option value="denied">{t("Không được sử dụng", "Not allowed")}</option>
                </select>
              </Field>
              <Field label={t("Căn cứ (công văn, giấy phép, người đồng ý)", "Basis (letter, licence, who agreed)")}><textarea className="field" name="note" rows={2} maxLength={1000} defaultValue={source.rights_note} /></Field>
            </ActionForm>
          ) : source.rights === "unknown" && <p>{t("Quản trị viên cần xác nhận quyền sử dụng trước khi xuất bản. Thầy cô vẫn có thể duyệt nội dung ngay.", "An administrator must confirm permission before anything is published. You can review the content now.")}</p>}
        </div>
      </Section>

      {loose.length > 0 && (
        <Section title={t(`Cảnh báo chung (${loose.length})`, `Notes on the whole file (${loose.length})`)}>
          <details className="card">
            <summary className="cursor-pointer font-semibold">{t("Xem các mục không tìm thấy trong tài liệu", "See what was not found in the file")}</summary>
            <ul className="mt-3 space-y-2 text-sm">
              {loose.map((f) => { const x = flagText(f, t); return <li key={f.id}><strong>{x.title}</strong>{x.detail && `: ${x.detail}`}{f.at && ` (${place(f.at, t)})`}</li>; })}
            </ul>
            {mine && <div className="mt-4"><ActionForm action={settleFlags.bind(null, loose.map((f) => f.id), true)} buttonClass="btn btn-line btn-sm" submit={t("Đã xem, ẩn các cảnh báo này", "Seen, hide these notes")} /></div>}
          </details>
        </Section>
      )}

      {rows.length > 0 && (
        <Section title={t("Nội dung theo chương và bài", "Content by chapter and lesson")}>
          <div className="space-y-3">
            {sorted.map(([key, c]) => {
              const all = [...c.lessons.values()].flatMap((l) => l.rows);
              const clean = all.filter((r) => r.status === "pending" && !errors(r) && r.kind !== "other" && r.chapter_no);
              return (
                <details key={key} className="card" open={sorted.length === 1}>
                  <summary className="cursor-pointer">
                    <strong>{c.title}</strong>{" "}
                    <span className="text-sm text-navy-soft">{t(`${all.filter((r) => r.status === "approved").length}/${all.length} mục đã duyệt`, `${all.filter((r) => r.status === "approved").length} of ${all.length} approved`)}</span>
                  </summary>
                  <div className="mt-4 space-y-5">
                    {mine && c.lessons.size > 1 && clean.length > 1 && (
                      <ActionForm action={sectionsDo.bind(null, "approve", clean.map((r) => r.id))} buttonClass="btn btn-line btn-sm" submit={t(`Duyệt cả chương: ${clean.length} mục không có lỗi`, `Approve the chapter: ${clean.length} sections without errors`)}
                        confirm={t("Thầy cô đã đối chiếu các mục của chương này với tài liệu gốc?", "Have you checked this chapter's sections against the original file?")} />
                    )}
                    {[...c.lessons].sort(([a], [b]) => (Number(a) || 999) - (Number(b) || 999)).map(([lk, l]) => {
                      const ready = l.rows.filter((r) => r.status === "pending" && !errors(r) && r.kind !== "other" && r.chapter_no);
                      return (
                        <div key={lk}>
                          <h3 className="mb-1.5 font-semibold">{l.title}</h3>
                          <ul className="divide-y divide-line rounded-lg border border-line">
                            {l.rows.map((r) => (
                              <li key={r.id}>
                                <Link href={`/teacher/materials/${id}/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-mist">
                                  <span className="wrap-anywhere">
                                    {t(...KIND_LABEL[r.kind])}{["mini_project", "lesson_plan", "segment_plan", "other"].includes(r.kind) && `: ${r.title}`}
                                    {r.page && <span className="text-sm text-navy-soft">, {t("trang", "page")} {r.page}</span>}
                                  </span>
                                  <span className="flex flex-wrap gap-1.5">
                                    {errors(r) > 0 && <Badge tone="wrong">{t(`${errors(r)} lỗi`, `${errors(r)} errors`)}</Badge>}
                                    {r.flags.length > errors(r) && <Badge tone="gold">{t(`${r.flags.length - errors(r)} cảnh báo`, `${r.flags.length - errors(r)} warnings`)}</Badge>}
                                    <ReviewBadge status={r.status} published={r.published} t={t} />
                                  </span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                          {mine && ready.length > 1 && (
                            <div className="mt-2">
                              <ActionForm action={sectionsDo.bind(null, "approve", ready.map((r) => r.id))} buttonClass="btn btn-line btn-sm" submit={t(`Duyệt ${ready.length} mục không có lỗi`, `Approve ${ready.length} sections without errors`)}
                                confirm={t("Thầy cô đã đối chiếu các mục này với tài liệu gốc?", "Have you checked these sections against the original file?")} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
        </Section>
      )}

      {mine && !live && (
        <ActionForm action={async () => { "use server"; return deleteSource(id); }} buttonClass="btn btn-danger btn-sm" submit={t("Xóa tài liệu này", "Delete this file")}
          confirm={t("Xóa tệp nguồn, mọi mục đã trích xuất và kết quả duyệt? Không thể hoàn tác.", "Delete the source file, every extracted section and all reviews? This cannot be undone.")} />
      )}
    </Page>
  );
}
