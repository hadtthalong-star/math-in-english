import Link from "next/link";
import { notFound } from "next/navigation";
import { copySection } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { MathInline } from "@/components/math-text";
import { MaterialView } from "@/components/material-view";
import { StatusBadge } from "@/components/teach/bits";
import { PlanView } from "@/components/teach/rich";
import { Star } from "@/components/teach/star";
import { TeachForm } from "@/components/teach/teach-form";
import { Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { keyRows, pairUp } from "@/lib/lesson/source";
import { assetUrls } from "@/lib/asset-urls";
import { KIND_LABEL } from "@/lib/materials";
import { db } from "@/lib/supabase/server";
import { favourites, lessonKey, nameOf, placeOf, section, sections } from "@/lib/teach/bank";
import { isPlan, parsePlan } from "@/lib/teach/plan";

export default async function ViewSection({ params }: PageProps<"/teacher/view/[id]">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  const supabase = await db();
  const s = await section(supabase, id);
  if (!s) notFound();
  const plan = isPlan(s.kind);
  const [urls, stars, all, links] = await Promise.all([
    assetUrls(supabase, s.assets), favourites(supabase),
    sections(supabase, ["objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet", "useful_language", "lesson_plan", "segment_plan", "mini_project"], s.grade, false),
    s.kind === "worksheet" ? supabase.from("material_links").select("key_id, key_at").eq("worksheet_id", id).then(must) : [],
  ]);
  const near = s.kind === "answer_key" ? [] : all.filter((x) => x.source_id === s.source_id && lessonKey(x) === lessonKey(s));
  const key = links[0] ? await section(supabase, links[0].key_id) : null;
  const row = key && keyRows(key.blocks, key.fixes).find((r) => r.at === links[0].key_at);
  const pairs = row ? pairUp(s.blocks, s.fixes, row) : [];
  const parts = isPlan(s.kind) ? parsePlan(s.kind, s.blocks, s.fixes, s.assets) : [];
  return (
    <Page title={nameOf(s)} intro={`${t(...KIND_LABEL[s.kind])}. ${placeOf(s, t)}`}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {s.kind !== "answer_key" && <Link className="btn btn-gold" href={`/teacher/present?section=${id}`}>{t("Trình chiếu", "Present")}</Link>}
        {(plan || s.kind === "worksheet") && <ActionForm className="" submit={t("Tạo bản sao để sửa", "Make a copy to edit")} buttonClass="btn btn-line" action={async () => { "use server"; return copySection(id); }} />}
        {!plan && s.published && s.lesson_id && <Link className="btn btn-line" href={`/teacher/assign?lesson=${s.lesson_id}`}>{t("Giao bài học này", "Set this lesson")}</Link>}
        <Star label on={stars.has(`section:${id}`)} item={{ kind: "section", ref: id, title: nameOf(s), detail: `${t(...KIND_LABEL[s.kind])}, ${placeOf(s, t)}`, href: `/teacher/view/${id}` }} />
        <Link className="link text-sm" href={`/teacher/materials/${s.source_id}/${id}`}>{t("Mở trang kiểm duyệt", "Open the review page")}</Link>
        <StatusBadge s={s} />
      </div>
      {near.length > 1 && (
        <nav aria-label={t("Các mục cùng bài", "Other sections of this lesson")} className="mb-7 flex flex-wrap gap-2">
          {near.map((x) => <Link key={x.id} href={`/teacher/view/${x.id}`} aria-current={x.id === id ? "page" : undefined} className={`btn btn-sm ${x.id === id ? "" : "btn-line"}`}>{t(...KIND_LABEL[x.kind])}</Link>)}
        </nav>
      )}
      {plan && <TeachForm sectionId={id} />}
      {plan ? <PlanView contents={t("Mục lục", "Contents")} parts={parts} urls={urls} empty={t("Tài liệu gốc để trống phần này.", "The original leaves this part empty.")} /> : <div className="card"><MaterialView blocks={s.blocks} fixes={s.fixes} urls={urls} /></div>}
      {s.kind === "worksheet" && (
        <div className="mt-9"><Section title={t("Đáp án", "Answer key")}>
          {pairs.length ? (
            <div className="table-wrap"><table className="table"><thead><tr><th>{t("Bài tập", "Exercise")}</th><th>{t("Đáp án", "Answer")}</th></tr></thead>
              <tbody lang="en">{pairs.map((p) => <tr key={p.exercise.no}><td>{p.exercise.no}</td><td className="whitespace-pre-line">{p.answer ? <MathInline text={p.answer} /> : <span className="text-wrong">{t("Chưa có đáp án", "No answer")}</span>}</td></tr>)}</tbody></table></div>
          ) : <p className="text-navy-soft">{t("Phiếu này chưa được nối với đáp án. ", "No answers are linked to this worksheet. ")}<Link className="link" href={`/teacher/materials/${s.source_id}/${id}`}>{t("Nối đáp án", "Link the answers")}</Link></p>}
        </Section></div>
      )}
    </Page>
  );
}
