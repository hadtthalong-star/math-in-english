import { removeItem } from "@/actions/teach";
import type { Result } from "@/lib/action";
import { getT } from "@/lib/i18n";
import { GRADES } from "@/lib/types";
import { ActionForm } from "./action-form";
import { Field } from "./ui";

export async function GradeSelect({ value }: { value?: number | null }) {
  const { t } = await getT();
  return (
    <Field label={t("Lớp", "Grade")}>
      <select className="field" name="grade" defaultValue={value ?? 6}>{GRADES.map((g) => <option key={g} value={g}>{t("Lớp", "Grade")} {g}</option>)}</select>
    </Field>
  );
}

export async function Titles({ row }: { row?: { title_en: string; title_vi: string } | null }) {
  const { t } = await getT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Tiêu đề tiếng Anh", "English title")}><input className="field" name="title_en" lang="en" required maxLength={200} defaultValue={row?.title_en} /></Field>
      <Field label={t("Tiêu đề tiếng Việt", "Vietnamese title")}><input className="field" name="title_vi" lang="vi" required maxLength={200} defaultValue={row?.title_vi} /></Field>
    </div>
  );
}

export async function AudienceSelect({ classes, value }: { classes: { id: string; name: string }[]; value?: string | null }) {
  const { t } = await getT();
  return (
    <Field label={t("Giao cho", "Set for")}>
      <select className="field" name="class_id" defaultValue={value ?? ""}>
        <option value="">{t("Cả khối", "The whole grade")}</option>
        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </Field>
  );
}

export const Check = ({ name, label, checked }: { name: string; label: string; checked?: boolean }) => (
  <label className="flex min-h-10 items-center gap-3 font-semibold">
    <input type="checkbox" className="size-5 shrink-0 accent-navy" name={name} defaultChecked={checked} />
    {label}
  </label>
);

export async function MathHelp() {
  const { t } = await getT();
  return (
    <p className="text-sm text-navy-soft">
      {t("Công thức: ", "Formulas: ")}<code>$\frac&#123;1&#125;&#123;2&#125;$</code>{t(", riêng một dòng: ", ", on its own line: ")}<code>$$x^2$$</code>
      {t(". Tiêu đề: ", ". Heading: ")}<code>## …</code>{t(". Danh sách: ", ". List: ")}<code>- …</code>{t(". In đậm: ", ". Bold: ")}<code>**…**</code>
    </p>
  );
}

export async function DeleteButton({ table, id, what }: { table: Parameters<typeof removeItem>[0]; id: string; what: string }) {
  const { t } = await getT();
  return (
    <ActionForm
      className="mt-6"
      action={async () => {
        "use server";
        return removeItem(table, id);
      }}
      submit={t(`Xóa ${what}`, `Delete ${what}`)}
      buttonClass="btn btn-danger"
      confirm={t(`Xóa ${what}? Không thể hoàn tác.`, `Delete this ${what}? This cannot be undone.`)}
    />
  );
}

/** Copies a test or project to another class as a draft. */
export async function CopyFor({ action, classes }: { action: (data: FormData) => Promise<Result>; classes: { id: string; name: string }[] }) {
  const { t } = await getT();
  return (
    <div className="card max-w-xl">
      <ActionForm action={action} submit={t("Tạo bản nháp cho lớp này", "Create a draft for this class")} buttonClass="btn btn-line">
        <Field label={t("Lớp nhận", "Class")} hint={t("Bản mới giữ nguyên nội dung, chưa công bố và chưa có hạn nộp.", "The copy keeps the content; it is not published and has no due date.")}><select className="field" name="class_id" required>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </ActionForm>
    </div>
  );
}
