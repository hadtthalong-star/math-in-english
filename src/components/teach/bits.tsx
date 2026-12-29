import type { SupabaseClient } from "@supabase/supabase-js";
import { getT } from "@/lib/i18n";
import { STAFF_ONLY } from "@/lib/materials";
import { lessonKey, nameOf, sections, type BankSection } from "@/lib/teach/bank";
import { GRADES } from "@/lib/types";
import { Badge, Field } from "../ui";

/** Plans and answer keys are never shown to students, so for them only the review counts. */
export async function StatusBadge({ s }: { s: Pick<BankSection, "kind" | "status" | "published"> }) {
  const { t } = await getT();
  if (STAFF_ONLY.includes(s.kind)) return s.status === "approved" ? <Badge tone="right">{t("Đã duyệt", "Approved")}</Badge> : <Badge>{t("Chưa kiểm duyệt", "Not reviewed yet")}</Badge>;
  return s.published ? <Badge tone="right">{t("Đã xuất bản", "Published")}</Badge> : <Badge>{t("Chưa xuất bản cho học sinh", "Not published to students")}</Badge>;
}

/** Every lesson that has original material, by grade. */
export async function LessonPicker({ supabase }: { supabase: SupabaseClient }) {
  const { t } = await getT();
  const all = await sections(supabase, ["objective", "vocabulary", "worked_examples", "worksheet"], 0, false);
  const lessons = new Map(all.map((s) => [lessonKey(s), s]));
  return (
    <Field label={t("Bài học", "Lesson")}>
      <select className="field" name="lesson" required defaultValue="">
        <option value="" disabled>{t("Chọn bài", "Choose a lesson")}</option>
        {GRADES.map((g) => <optgroup key={g} label={`${t("Lớp", "Grade")} ${g}`}>{[...lessons].filter(([, s]) => s.grade === g).map(([key, s]) => <option key={key} value={key}>{s.lesson_no ? `${t("Bài", "Lesson")} ${s.lesson_no}. ` : ""}{s.lesson_title || nameOf(s)}</option>)}</optgroup>)}
      </select>
    </Field>
  );
}

export async function AiOff() {
  const { t } = await getT();
  return <p className="rounded-xl border border-gold bg-gold-soft px-5 py-4">{t("AI chưa bật: quản trị hệ thống cần cấu hình ANTHROPIC_API_KEY trên máy chủ. Các phần không dùng AI vẫn hoạt động.", "AI is off: the site owner needs to set ANTHROPIC_API_KEY on the server. Everything that does not use AI still works.")}</p>;
}

type DocRow = { id: string; kind: string; title: string; grade: number; source_label: string; ai: boolean; updated_at: string; approved_at: string | null };
export const DOC_KIND: Record<string, [string, string]> = { lesson_plan: ["Giáo án", "Lesson plan"], segment_plan: ["Kế hoạch phân đoạn", "Segment plan"], worksheet: ["Phiếu bài tập", "Worksheet"] };
export const DOC_COLUMNS = "id, kind, title, grade, source_label, ai, updated_at, approved_at";
export type { DocRow };
