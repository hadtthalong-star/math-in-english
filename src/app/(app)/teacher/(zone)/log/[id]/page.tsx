import Link from "next/link";
import { notFound } from "next/navigation";
import { removeOwn, saveTeaching, type LogAnswer, type LogStep } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { Check } from "@/components/form-bits";
import { MathInline } from "@/components/math-text";
import { ClassOptions } from "@/components/teach/teach-form";
import { Field, Page, Section } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export default async function LogPage({ params }: PageProps<"/teacher/log/[id]">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  const { data: r } = await (await db()).from("teach_log").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const steps = r.steps as LogStep[];
  const sum = (k: "planned" | "minutes") => steps.reduce((n, s) => n + (s[k] ?? 0), 0);
  const plan = r.doc_id ? { view: `/teacher/docs/${r.doc_id}`, show: `/teacher/present?doc=${r.doc_id}` } : r.section_id ? { view: `/teacher/view/${r.section_id}`, show: `/teacher/present?section=${r.section_id}` } : null;
  return (
    <Page title={r.title} intro={`${t("Nhật ký dạy học", "Teaching record")}, ${t("Lớp", "Grade")} ${r.grade}`}>
      {plan && <div className="mb-6 flex flex-wrap gap-3"><Link className="btn btn-gold" href={plan.show} target="_blank">{t("Mở trình chiếu ở tab mới", "Open slides in a new tab")}</Link><Link className="btn btn-line" href={plan.view} target="_blank">{t("Mở kế hoạch", "Open the plan")}</Link></div>}
      <ActionForm className="space-y-6" submit={t("Lưu nhật ký", "Save record")} action={async (data) => { "use server"; return saveTeaching(id, data); }}>
        <div className="card grid gap-4 sm:grid-cols-2"><ClassOptions value={r.class_id} /><Field label={t("Ngày dạy", "Date")}><input className="field" type="date" name="taught_on" required defaultValue={r.taught_on} /></Field></div>
        <Section title={t("Các bước đã thực hiện", "Steps carried out")}>
          <ol className="divide-y divide-line rounded-xl border border-line bg-white">
            {steps.map((s, i) => (
              <li key={s.key} className="grid items-end gap-x-4 gap-y-2 p-4 sm:grid-cols-[1.3fr_8rem_1.2fr]">
                <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 shrink-0 accent-navy" name={`done${i}`} defaultChecked={s.done} /><span lang="en"><MathInline text={s.title} /></span></label>
                <label className="block"><span className="label">{t("Phút thực tế", "Real minutes")}</span><input className="field" type="number" min={1} max={300} name={`minutes${i}`} defaultValue={s.minutes ?? ""} placeholder={s.planned ? String(s.planned) : ""} /></label>
                <label className="block"><span className="label">{t("Ghi chú", "Note")}</span><input className="field" name={`note${i}`} maxLength={1000} defaultValue={s.note} /></label>
              </li>
            ))}
          </ol>
          {sum("minutes") > 0 && <p className="mt-2 text-sm text-navy-soft">{t(`Đã ghi ${sum("minutes")} phút`, `${sum("minutes")} minutes recorded`)}{sum("planned") > 0 && t(`, các bước có ghi thời gian trong kế hoạch: ${sum("planned")} phút`, `, steps timed in the plan: ${sum("planned")} minutes`)}.</p>}
        </Section>
        <Section title="Teacher Reflection">
          <div className="card space-y-4">
            {(r.reflection as LogAnswer[]).map((x, i) => <label key={i} className="block"><span className="label" lang="en"><MathInline text={x.q} /></span><textarea className="field" name={`a${i}`} rows={2} maxLength={3000} defaultValue={x.a} /></label>)}
            <Field label={t("Ghi chú chung", "General notes")} hint={t("Không ghi thông tin riêng tư của học sinh.", "Leave out private details of students.")}><textarea className="field" name="notes" rows={3} maxLength={5000} defaultValue={r.notes} /></Field>
          </div>
        </Section>
        <Check name="finished" label={t("Tiết dạy đã hoàn thành", "The lesson is finished")} checked={!!r.finished_at} />
      </ActionForm>
      <ActionForm className="mt-8" submit={t("Xóa nhật ký này", "Delete this record")} buttonClass="btn btn-danger" confirm={t("Xóa nhật ký này? Không thể hoàn tác.", "Delete this record? This cannot be undone.")} action={async () => { "use server"; return removeOwn("teach_log", id); }} />
    </Page>
  );
}
