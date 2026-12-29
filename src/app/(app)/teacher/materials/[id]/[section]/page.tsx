import Link from "next/link";
import { notFound } from "next/navigation";
import { classifySection, fixBlock, linkAnswers, projectFromMaterial, rejectSection, sectionsDo, settleFlags } from "@/actions/materials";
import { ActionForm } from "@/components/action-form";
import { MathArea } from "@/components/editors";
import { ReviewBadge, RightsBadge } from "@/components/material-badges";
import { MaterialView } from "@/components/material-view";
import { MathInline } from "@/components/math-text";
import { Badge, Field, Page } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { correctionsFor } from "@/lib/import/corrections";
import { filePath, pdfPath } from "@/lib/import/store";
import { paras, paraText } from "@/lib/import/text";
import { KINDS, type Kind } from "@/lib/import/types";
import { fmtDate } from "@/lib/lang";
import { keyRows, pairUp } from "@/lib/lesson/source";
import { assetUrls } from "@/lib/asset-urls";
import { flagText, KIND_LABEL, place, STAFF_ONLY, type FlagRow } from "@/lib/materials";
import { db } from "@/lib/supabase/server";

export default async function Review({ params, searchParams }: PageProps<"/teacher/materials/[id]/[section]">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { id, section } = await params;
  const { edit } = await searchParams;
  const supabase = await db();
  const { data: s } = await supabase
    .from("material_sections")
    .select("*, source:material_sources!inner(id, title, file_name, kind, sha256, rights, uploaded_by), reviewer:profiles!reviewed_by(full_name), flags:material_flags(id, code, level, at, detail, resolved_at)")
    .eq("id", section).eq("source_id", id).maybeSingle();
  if (!s) notFound();
  const near = must(await supabase.from("material_sections").select("id, position").eq("source_id", id).in("position", [s.position - 1, s.position + 1]));
  const urls = await assetUrls(supabase, s.assets);
  const { data: original } = await supabase.storage.from("materials").createSignedUrl(filePath(s.source), 3600, s.source.kind === "docx" ? { download: s.source.file_name } : undefined);
  const prepared = correctionsFor(s.source.sha256);
  const { data: copy } = prepared ? await supabase.storage.from("materials").createSignedUrl(pdfPath(id), 3600) : { data: null };

  const sheet = s.kind === "worksheet";
  const link = sheet ? must(await supabase.from("material_links").select("key_id, key_at").eq("worksheet_id", section)).at(0) : undefined;
  const keys = sheet ? must(await supabase.from("material_sections").select("id, chapter_no, blocks, fixes").eq("source_id", id).eq("kind", "answer_key").order("position")) : [];
  const answers = keys.flatMap((k) => keyRows(k.blocks, k.fixes).map((r) => ({ ...r, key: k.id as string, chapter: k.chapter_no as number | null })));
  const answer = answers.find((r) => r.key === link?.key_id && r.at === link?.key_at);
  const pairs = sheet ? pairUp(s.blocks, s.fixes, answer) : [];

  const mine = user.role === "admin" || s.source.uploaded_by === user.id;
  const canEdit = mine && !s.published;
  const base = `/teacher/materials/${id}/${section}`;
  const flags = s.flags as FlagRow[];
  const open = flags.filter((f) => !f.resolved_at).sort((a, b) => a.level.localeCompare(b.level));
  const errors = open.filter((f) => f.level === "error").length;
  const groups = Map.groupBy(open, (f) => f.code);
  const at = typeof edit === "string" && canEdit ? edit : undefined;
  const target = at ? paras(s.blocks).find((p) => p.at === at) : undefined;
  const step = (d: number) => near.find((n) => n.position === s.position + d);
  const fixed = Object.keys(s.fixes).length;

  return (
    <Page
      title={t(...KIND_LABEL[s.kind as Kind])}
      intro={[s.chapter_no && `${t("Chương", "Chapter")} ${s.chapter_no}. ${s.chapter_title}`, s.lesson_no ? `${t("Bài", "Lesson")} ${s.lesson_no}. ${s.lesson_title}` : s.title].filter(Boolean).join(" / ")}
      action={
        <span className="flex flex-wrap gap-2">
          {step(-1) && <Link className="btn btn-line btn-sm" href={`/teacher/materials/${id}/${step(-1)!.id}`}>{t("Mục trước", "Previous")}</Link>}
          {step(1) && <Link className="btn btn-line btn-sm" href={`/teacher/materials/${id}/${step(1)!.id}`}>{t("Mục sau", "Next")}</Link>}
          <Link className="btn btn-line btn-sm" href={`/teacher/materials/${id}`}>{t("Về tài liệu", "Back to file")}</Link>
        </span>
      }
    >
      <p className="mb-4 flex flex-wrap gap-2">
        <ReviewBadge status={s.status} published={s.published} t={t} /><RightsBadge rights={s.source.rights} t={t} />
        {fixed > 0 && <Badge tone="gold">{t(`${fixed} chỗ đã sửa`, `${fixed} corrections`)}</Badge>}
        {STAFF_ONLY.includes(s.kind) && <Badge>{t("Chỉ giáo viên xem", "Teachers only")}</Badge>}
      </p>
      <div className="grid gap-8 lg:grid-cols-[1.9fr_1fr]">
        <div className="card min-w-0">
          <MaterialView
            blocks={s.blocks}
            fixes={s.fixes}
            urls={urls}
            marks={new Set(open.map((f) => f.at))}
            editHref={canEdit ? (x) => `${base}?edit=${encodeURIComponent(x)}` : undefined}
            editLabel={t("Sửa", "Correct")}
            editing={target && {
              at: target.at,
              form: (
                <div className="space-y-3 rounded-lg border border-gold bg-gold-soft p-4 text-base font-normal">
                  <p className="text-sm"><strong>{t("Bản gốc", "Original")}:</strong> <span className="whitespace-pre-wrap"><MathInline text={paraText(target)} /></span></p>
                  <ActionForm key={at} action={fixBlock.bind(null, section, target.at)} buttonClass="btn btn-sm" submit={t("Lưu bản sửa", "Save correction")}>
                    <MathArea name="text" label={t("Nội dung sửa", "Corrected text")} defaultValue={paraText(target, s.fixes)} rows={4} required lang="en" />
                    {target.runs.some((r) => r.t === "i") && <p className="text-sm">{t("Đoạn này có hình; bản sửa sẽ thay cả hình bằng chữ.", "This passage has a picture; the correction replaces it with text.")}</p>}
                    {s.fixes[target.at] !== undefined && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="reset" /> {t("Bỏ bản sửa, dùng lại bản gốc", "Remove the correction and use the original")}</label>}
                  </ActionForm>
                  <Link scroll={false} className="link text-sm" href={base}>{t("Đóng", "Close")}</Link>
                </div>
              ),
            }}
          />
        </div>
        <aside className="space-y-6 self-start lg:sticky lg:top-4">
          <section className="card space-y-3">
            <h2 className="font-bold">{t("Vị trí trong nguồn", "Position in the source")}</h2>
            <p className="text-sm wrap-anywhere">
              {s.source.title}{s.page && `, ${t("trang", "page")} ${s.page}`}<br />
              {place(s.at_from, t)} → {place(s.at_to, t)}
            </p>
            {copy && prepared && <p><a className="link text-sm" href={copy.signedUrl + (s.page ? `#page=${s.page + prepared.pdf.shift}` : "")} target="_blank" rel="noopener noreferrer">{s.page ? t(`Mở bản PDF ở trang ${s.page}`, `Open the PDF at page ${s.page}`) : t("Mở bản PDF", "Open the PDF")}</a></p>}
            {original && <a className="link text-sm" href={original.signedUrl + (s.source.kind === "pdf" && s.page ? `#page=${s.page}` : "")} target="_blank" rel="noopener noreferrer">{t("Mở tệp gốc để đối chiếu", "Open the original file")}</a>}
          </section>

          <section className="card space-y-4">
            <h2 className="font-bold">{t(`Cần kiểm tra (${open.length})`, `To check (${open.length})`)}</h2>
            {open.length === 0 && <p className="text-sm text-navy-soft">{t("Không còn lỗi hay cảnh báo.", "No open errors or warnings.")}</p>}
            {[...groups].map(([code, list]) => (
              <div key={code} className="border-t border-line pt-3 text-sm first-of-type:border-0 first-of-type:pt-0">
                <p className="font-semibold"><Badge tone={list[0].level === "error" ? "wrong" : "gold"}>{list[0].level === "error" ? t("Lỗi", "Error") : t("Cảnh báo", "Warning")}</Badge> {flagText(list[0], t).title}</p>
                <ul className="my-2 max-h-56 space-y-1 overflow-y-auto">
                  {list.map((f) => (
                    <li key={f.id} className="wrap-anywhere">
                      {f.at && <a className="link" href={`#b-${f.at}`}>{place(f.at, t)}</a>} <MathInline text={flagText(f, t).detail} />
                    </li>
                  ))}
                </ul>
                {canEdit && <ActionForm action={settleFlags.bind(null, list.map((f) => f.id), true)} buttonClass="btn btn-line btn-sm" className="" submit={list.length > 1 ? t(`Đã kiểm tra cả ${list.length} chỗ`, `All ${list.length} checked`) : t("Đã kiểm tra", "Checked")} />}
              </div>
            ))}
            {flags.length > open.length && (
              <details className="text-sm">
                <summary className="cursor-pointer">{t(`${flags.length - open.length} chỗ đã kiểm tra`, `${flags.length - open.length} already checked`)}</summary>
                <ul className="mt-2 space-y-2">
                  {flags.filter((f) => f.resolved_at).map((f) => (
                    <li key={f.id} className="wrap-anywhere">
                      {flagText(f, t).title}: <MathInline text={flagText(f, t).detail} />
                      {canEdit && <ActionForm action={settleFlags.bind(null, [f.id], false)} buttonClass="link" className="" submit={t("Mở lại", "Reopen")} />}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {sheet && (
            <section className="card space-y-4">
              <h2 className="font-bold">{t("Đáp án của phiếu này", "Answers to this worksheet")}</h2>
              {answer ? (
                <>
                  <p className="text-sm wrap-anywhere"><Link className="link" href={`/teacher/materials/${id}/${answer.key}#b-${answer.at}`}>{answer.label}</Link></p>
                  <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
                    {pairs.map((p, i) => (
                      <li key={i} className="wrap-anywhere">
                        <strong>Ex {p.exercise.no}.</strong>{" "}
                        {p.state === "none" ? <Badge tone="gold">{t("Thiếu đáp án", "No answer")}</Badge> : <span className="whitespace-pre-line"><MathInline text={p.answer} /></span>}
                        {p.state === "whole" && <span className="block text-navy-soft">{t("Đáp án không chia theo từng ý của đề.", "The answer does not follow the parts of the exercise.")}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="text-sm">{answers.length ? t("Chưa liên kết với dòng đáp án nào.", "Not linked to any row of the answer key.") : t("Tài liệu này không có đáp án.", "This file has no answer key.")}</p>}
              {mine && answers.length > 0 && (
                <ActionForm key={`${link?.key_id}${link?.key_at}`} action={linkAnswers.bind(null, section)} buttonClass="btn btn-line btn-sm" submit={t("Lưu liên kết", "Save link")}>
                  <Field label={t("Dòng đáp án", "Row of the answer key")}>
                    <select className="field" name="row" defaultValue={answer ? `${answer.key}|${answer.at}` : ""}>
                      <option value="">{t("Không liên kết", "No link")}</option>
                      {answers.map((r) => <option key={`${r.key}${r.at}`} value={`${r.key}|${r.at}`}>{r.chapter ? `${t("Chương", "Chapter")} ${r.chapter}: ` : ""}{r.label}</option>)}
                    </select>
                  </Field>
                </ActionForm>
              )}
            </section>
          )}

          {mine && (
            <section className="card space-y-4">
              <h2 className="font-bold">{t("Duyệt và xuất bản", "Review and publish")}</h2>
              {s.reviewer && s.status !== "pending" && <p className="text-sm text-navy-soft">{s.reviewer.full_name}, {fmtDate(s.reviewed_at, lang)}</p>}
              {s.published ? (
                <>
                  <ActionForm action={sectionsDo.bind(null, "unpublish", [section])} buttonClass="btn btn-line" submit={t("Gỡ xuống", "Take down")} />
                  {s.kind === "mini_project" && <ActionForm action={projectFromMaterial.bind(null, section)} buttonClass="btn btn-line" submit={t("Tạo bản nháp Mini Project để giao", "Create a draft project to assign")} />}
                </>
              ) : (
                <>
                  {s.status !== "approved" && (errors
                    ? <p className="text-sm">{t("Xử lý hết lỗi rồi mới duyệt được.", "Settle every error before approving.")}</p>
                    : <ActionForm action={sectionsDo.bind(null, "approve", [section])} submit={t("Duyệt mục này", "Approve this section")} />)}
                  {s.status === "approved" && (s.source.rights === "permitted"
                    ? <ActionForm action={sectionsDo.bind(null, "publish", [section])} buttonClass="btn btn-gold" submit={t("Xuất bản", "Publish")} />
                    : <p className="text-sm">{t("Chờ quản trị viên xác nhận quyền sử dụng tài liệu để xuất bản.", "Waiting for an administrator to confirm permission to use this material.")}</p>)}
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">{t("Trả lại kèm ghi chú", "Send back with a note")}</summary>
                    <div className="mt-3">
                      <ActionForm action={rejectSection.bind(null, section)} reset buttonClass="btn btn-danger btn-sm" submit={t("Trả lại", "Send back")}>
                        <Field label={t("Cần sửa gì", "What needs changing")}><textarea className="field" name="note" rows={2} required maxLength={1000} /></Field>
                      </ActionForm>
                    </div>
                  </details>
                  <details open={s.kind === "other" || !s.chapter_no}>
                    <summary className="cursor-pointer text-sm font-semibold">{t("Sửa phân loại", "Change classification")}</summary>
                    <div className="mt-3">
                      <ActionForm key={`${s.kind}${s.chapter_no}${s.lesson_no}`} action={classifySection.bind(null, section)} buttonClass="btn btn-line btn-sm" submit={t("Lưu phân loại", "Save classification")}>
                        <Field label={t("Loại mục", "Section type")}>
                          <select className="field" name="kind" defaultValue={s.kind}>{KINDS.map((k) => <option key={k} value={k}>{t(...KIND_LABEL[k])}</option>)}</select>
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                          <Field label={t("Chương số", "Chapter no.")}><input className="field" type="number" min={1} max={99} name="chapter" defaultValue={s.chapter_no ?? ""} /></Field>
                          <Field label={t("Bài số", "Lesson no.")}><input className="field" type="number" min={1} max={200} name="lesson" defaultValue={s.lesson_no ?? ""} /></Field>
                        </div>
                      </ActionForm>
                    </div>
                  </details>
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </Page>
  );
}
