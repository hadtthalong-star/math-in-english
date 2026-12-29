import Link from "next/link";
import { MaterialUpload } from "@/components/material-upload";
import { RightsBadge, SourceBadge } from "@/components/material-badges";
import { Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { aiReady } from "@/lib/ai";
import { fmtDate } from "@/lib/lang";
import { db } from "@/lib/supabase/server";

// Reading a long file happens inside one server action.
export const maxDuration = 300;

export default async function Materials() {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const sources = must(await (await db()).from("material_sources").select("id, title, kind, grade, status, rights, created_at, sections:material_sections(count)").order("created_at", { ascending: false }));
  return (
    <Page
      title={t("Nhập học liệu", "Import materials")}
      intro={t("Tải tài liệu lên, duyệt từng mục, rồi xuất bản cho học sinh.", "Upload a file, review each section, then publish it to students.")}
      action={<Link className="btn btn-line" href="/materials">{t("Thư viện đã xuất bản", "Published library")}</Link>}
    >
      <div className="grid gap-x-8 lg:grid-cols-[1.4fr_1fr]">
        <Section title={t("Tài liệu nguồn", "Source files")}>
          {sources.length ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {sources.map((s) => (
                <li key={s.id}>
                  <Link href={`/teacher/materials/${s.id}`} className="block px-5 py-4 hover:bg-mist">
                    <span className="block font-semibold wrap-anywhere">{s.title}</span>
                    <span className="mt-0.5 block text-sm text-navy-soft">
                      {s.kind.toUpperCase()}, {t("lớp", "grade")} {s.grade}, {t(`${s.sections[0].count} mục`, `${s.sections[0].count} sections`)}, {fmtDate(s.created_at, lang)}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-2"><SourceBadge status={s.status} t={t} /><RightsBadge rights={s.rights} t={t} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>{t("Chưa có tài liệu nào. Tải tệp đầu tiên lên để bắt đầu.", "No files yet. Upload the first one to begin.")}</Empty>}
        </Section>
        <Section title={t("Tải tài liệu", "Upload a file")}><MaterialUpload ocr={aiReady()} /></Section>
      </div>
    </Page>
  );
}
