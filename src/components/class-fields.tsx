import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { GradeSelect } from "./form-bits";
import { Field } from "./ui";

/** Vietnamese school years start in August. */
function schoolYear() {
  const d = new Date(now());
  const start = d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${start}-${start + 1}`;
}

export async function ClassFields({ row }: { row?: { id: string; name: string; grade: number; school_year: string } }) {
  const { t } = await getT();
  return (
    <>
      <input type="hidden" name="id" value={row?.id ?? ""} />
      <Field label={t("Tên lớp", "Class name")}><input className="field" name="name" required maxLength={80} placeholder="9A1" defaultValue={row?.name} /></Field>
      <GradeSelect value={row?.grade} />
      <Field label={t("Năm học", "School year")}><input className="field" name="school_year" required pattern="\d{4}-\d{4}" placeholder="2026-2027" defaultValue={row?.school_year ?? schoolYear()} /></Field>
    </>
  );
}
