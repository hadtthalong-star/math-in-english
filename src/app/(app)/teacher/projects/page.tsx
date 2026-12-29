import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { projectFromMaterial } from "@/actions/materials";
import { Badge, Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";

type Row = { id: string; title_en: string; title_vi: string; grade: number; class_id: string | null; due_at: string | null; published: boolean; team: boolean; class: { name: string } | null; submissions: { graded_at: string | null }[] };

export default async function TeacherProjects() {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const rows = must(
    await (await db()).from("projects").select("id, title_en, title_vi, grade, class_id, due_at, published, team, class:classes(name), submissions(graded_at)").order("created_at", { ascending: false }).limit(500),
  ) as unknown as Row[];
  const originals = must(await (await db()).from("material_sections").select("id, title, grade, chapter_no").eq("kind", "mini_project").eq("status", "approved").eq("published", true).order("grade").order("chapter_no")) as { id: string; title: string; grade: number; chapter_no: number | null }[];
  return (
    <Page title="Mini Projects" action={<Link className="btn btn-gold" href="/teacher/projects/new">{t("Tạo dự án", "Create a project")}</Link>}>
      <Section title={t("Từ tài liệu gốc", "From the originals")}>
        {originals.length ? (
          <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-white">
            {originals.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><span className="min-w-0 flex-1"><span lang="en" className="font-semibold">{o.title}</span><span className="block text-sm text-navy-soft">{t("Lớp", "Grade")} {o.grade}{o.chapter_no ? `, ${t("Chương", "Chapter")} ${o.chapter_no}` : ""}</span></span><ActionForm className="" action={projectFromMaterial.bind(null, o.id)} submit={t("Tạo bản nháp để giao", "Create a draft to set")} buttonClass="btn btn-line btn-sm" /></li>)}
          </ul>
        ) : <Empty>{t("Chưa có Mini Project gốc nào được duyệt và xuất bản. ", "No original mini project is approved and published yet. ")}<Link className="link" href="/teacher/materials">{t("Mở Học liệu để duyệt", "Open Materials to review them")}</Link></Empty>}
      </Section>
      <Section title={t("Các dự án đã tạo", "All projects")}>
      {rows.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t("Dự án", "Project")}</th><th>{t("Giao cho", "Set for")}</th><th>{t("Hạn nộp", "Due")}</th><th>{t("Đã chấm / đã nộp", "Graded / submitted")}</th><th>{t("Trạng thái", "Status")}</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td><Link className="link" href={`/teacher/projects/${p.id}`}>{title(p, lang)}</Link></td>
                  <td>{p.class_id ? (p.class?.name ?? t("Lớp khác", "Another class")) : `${t("Cả khối", "All of Grade")} ${p.grade}`}{p.team && <> <Badge>{t("Nhóm", "Groups")}</Badge></>}</td>
                  <td>{fmtDate(p.due_at, lang) || "–"}</td>
                  <td>{p.submissions.filter((s) => s.graded_at).length}/{p.submissions.length}</td>
                  <td>{p.published ? <Badge tone="right">{t("Đã công bố", "Published")}</Badge> : <Badge>{t("Bản nháp", "Draft")}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>{t("Chưa có dự án nào.", "There are no projects yet.")}</Empty>}
      </Section>
    </Page>
  );
}
