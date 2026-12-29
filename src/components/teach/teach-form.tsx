import { startTeaching } from "@/actions/zone";
import { must } from "@/lib/action";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { Field } from "../ui";

export const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export async function ClassOptions({ value, required }: { value?: string | null; required?: boolean }) {
  const { t } = await getT();
  const classes = must(await (await db()).from("classes").select("id, name, school_year").order("name"));
  return (
    <Field label={t("Lớp học", "Class")}>
      <select className="field" name="class_id" required={required} defaultValue={value ?? ""}>
        <option value="">{required ? t("Chọn lớp", "Choose a class") : t("Không gắn với lớp nào", "No class")}</option>
        {classes.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.school_year})</option>)}
      </select>
    </Field>
  );
}

/** Opens a teaching record for a plan. */
export async function TeachForm({ sectionId = "", docId = "" }: { sectionId?: string; docId?: string }) {
  const { t } = await getT();
  return (
    <details className="card mb-7">
      <summary className="font-bold">{t("Dạy theo kế hoạch này và ghi nhận tiến trình", "Teach this plan and keep a record")}</summary>
      <ActionForm className="mt-4 grid items-end gap-4 sm:grid-cols-3" action={startTeaching} submit={t("Bắt đầu ghi nhận", "Start the record")}>
        <input type="hidden" name="section_id" value={sectionId} /><input type="hidden" name="doc_id" value={docId} />
        <ClassOptions />
        <Field label={t("Ngày dạy", "Date")}><input className="field" type="date" name="taught_on" required defaultValue={today()} /></Field>
      </ActionForm>
    </details>
  );
}
