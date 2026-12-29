import Link from "next/link";
import { notFound } from "next/navigation";
import { MaterialView } from "@/components/material-view";
import { Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import type { Kind } from "@/lib/import/types";
import { assetUrls } from "@/lib/asset-urls";
import { KIND_LABEL } from "@/lib/materials";
import { db } from "@/lib/supabase/server";

export default async function Material({ params }: PageProps<"/materials/[id]">) {
  const user = await requireUser();
  const { t } = await getT();
  const { id } = await params;
  const supabase = await db();
  const { data: s } = await supabase.from("material_sections").select("*").eq("id", id).eq("published", true).maybeSingle();
  if (!s) notFound();
  const urls = await assetUrls(supabase, s.assets);
  return (
    <Page
      title={t(...KIND_LABEL[s.kind as Kind])}
      intro={`${t("Chương", "Chapter")} ${s.chapter_no}. ${s.chapter_title}${s.lesson_no ? ` / ${t("Bài", "Lesson")} ${s.lesson_no}. ${s.lesson_title}` : s.title ? ` / ${s.title}` : ""}`}
      action={
        <span className="flex flex-wrap gap-2">
          {user.role !== "student" && <Link className="btn btn-line" href={`/teacher/materials/${s.source_id}/${id}`}>{t("Mở trang duyệt", "Open review page")}</Link>}
          <Link className="btn btn-line" href={`/materials?grade=${s.grade}`}>{t("Về học liệu", "Back to materials")}</Link>
        </span>
      }
    >
      <div className="card"><MaterialView blocks={s.blocks} fixes={s.fixes} urls={urls} /></div>
      <p className="mt-3 text-sm text-navy-soft">{t("Nguồn", "Source")}: {s.source_label}{s.page && `, ${t("trang", "page")} ${s.page}`}</p>
    </Page>
  );
}
