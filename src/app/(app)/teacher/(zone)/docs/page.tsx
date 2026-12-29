import Link from "next/link";
import Form from "next/form";
import { newDoc } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { GradeSelect } from "@/components/form-bits";
import { DOC_COLUMNS, DOC_KIND, type DocRow } from "@/components/teach/bits";
import { DocList } from "@/components/teach/doc-list";
import { Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { favourites, matches } from "@/lib/teach/bank";

export default async function Docs({ searchParams }: PageProps<"/teacher/docs">) {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100).trim() : "";
  const supabase = await db();
  const [all, stars] = await Promise.all([supabase.from("teacher_docs").select(DOC_COLUMNS).eq("owner_id", user.id).order("updated_at", { ascending: false }).limit(500).then((r) => must(r) as DocRow[]), favourites(supabase)]);
  const docs = all.filter((d) => !q || matches(q, d.title, d.source_label, t(...DOC_KIND[d.kind])));
  return (
    <Page title={t("Bản của tôi", "My copies")} intro={t("Giáo án và phiếu bài tập bạn đã sao, tự soạn hoặc nhờ AI soạn nháp. Tài liệu gốc luôn được giữ nguyên.", "Plans and worksheets you copied, wrote or drafted with AI. The originals never change.")}>
      <div className="grid gap-x-8 lg:grid-cols-[1.7fr_1fr]">
        <div>
          <Form action="/teacher/docs" role="search" className="mb-6 flex items-end gap-3"><label className="block flex-1"><span className="label">{t("Tìm kiếm", "Search")}</span><input className="field" type="search" name="q" maxLength={100} defaultValue={q} /></label><button className="btn">{t("Tìm", "Search")}</button></Form>
          {docs.length ? <DocList docs={docs} stars={stars} /> : <Empty>{q ? t("Không tìm thấy bản nào phù hợp.", "Nothing matches.") : <>{t("Chưa có bản nào. Mở một giáo án trong ", "Nothing here yet. Open a plan in the ")}<Link className="link" href="/teacher/bank/plans">Lesson Plan Library</Link>{t(" rồi bấm “Tạo bản sao để sửa”.", " and choose “Make a copy to edit”.")}</>}</Empty>}
        </div>
        <Section title={t("Soạn mới theo mẫu gốc", "Start from the original structure")}>
          <div className="card">
            <ActionForm action={newDoc} submit={t("Tạo bản trống", "Create")}>
              <Field label={t("Loại", "Type")}><select className="field" name="kind">{Object.entries(DOC_KIND).map(([k, l]) => <option key={k} value={k}>{t(...l)}</option>)}</select></Field>
              <Field label={t("Tên", "Title")}><input className="field" name="title" required maxLength={300} /></Field>
              <GradeSelect />
            </ActionForm>
          </div>
        </Section>
      </div>
    </Page>
  );
}
