import Link from "next/link";
import { aiPlan } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { AiOff, DOC_COLUMNS, LessonPicker, type DocRow } from "@/components/teach/bits";
import { DocList } from "@/components/teach/doc-list";
import { Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { favourites } from "@/lib/teach/bank";

export default async function Assistant() {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const supabase = await db();
  const [docs, stars] = await Promise.all([supabase.from("teacher_docs").select(DOC_COLUMNS).eq("owner_id", user.id).eq("ai", true).neq("kind", "worksheet").order("updated_at", { ascending: false }).limit(20).then((r) => must(r) as DocRow[]), favourites(supabase)]);
  return (
    <Page title="AI Lesson Assistant" intro={t("AI đọc học liệu gốc của bài rồi soạn nháp theo đúng cấu trúc giáo án gốc. Bản nháp chỉ mình bạn thấy, cho đến khi bạn sửa và dùng.", "AI reads the original materials of a lesson and drafts a plan in the original structure. Only you see the draft.")}>
      {!aiReady() && <div className="mb-6"><AiOff /></div>}
      <div className="grid gap-x-8 lg:grid-cols-2">
        <Section title={t("Soạn nháp kế hoạch", "Draft a plan")}>
          <div className="card">
            <ActionForm action={aiPlan} submit={t("Soạn nháp bằng AI", "Draft with AI")}>
              <LessonPicker supabase={supabase} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("Loại kế hoạch", "Type of plan")}><select className="field" name="kind"><option value="lesson_plan">{t("Giáo án đầy đủ", "Full lesson plan")}</option><option value="segment_plan">{t("Kế hoạch phân đoạn", "Segment plan")}</option></select></Field>
                <Field label={t("Thời lượng (phút)", "Length (minutes)")}><input className="field" type="number" name="minutes" min={5} max={180} defaultValue={90} required /></Field>
              </div>
              <Field label={t("Yêu cầu thêm", "Your request")} hint={t("Ví dụ: lớp yếu tiếng Anh, thêm hoạt động cặp đôi. Không ghi tên hay thông tin riêng của học sinh.", "For example: weaker English, more pair work. Leave out names and personal details of students.")}><textarea className="field" name="request" rows={4} maxLength={3000} /></Field>
              <p className="text-sm text-navy-soft">{t("Giáo án đầy đủ có thể mất vài phút. Giữ trang này mở cho đến khi xong.", "A full plan can take a few minutes. Keep this page open until it is done.")}</p>
            </ActionForm>
          </div>
        </Section>
        <div>
          <Section title={t("Sửa từng phần cùng AI", "Improve one part at a time")}><p className="card">{t("Mở một giáo án trong ", "Open a plan in ")}<Link className="link" href="/teacher/docs">{t("Bản của tôi", "My copies")}</Link>{t(", bấm “Sửa” ở phần cần đổi rồi ghi yêu cầu cho AI. Đề xuất chỉ được dùng khi bạn đồng ý.", ", choose “Edit” on a part and tell AI what to change. Nothing changes until you accept it.")}</p></Section>
          {docs.length > 0 && <Section title={t("Bản nháp gần đây", "Recent drafts")}><DocList docs={docs} stars={stars} /></Section>}
        </div>
      </div>
    </Page>
  );
}
