import { deleteTopic, saveTopic } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { GradeSelect, Titles } from "@/components/form-bits";
import { Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { GRADES } from "@/lib/types";

type Topic = { id: string; grade: number; title_en: string; title_vi: string; position: number };

export default async function Topics() {
  await requireUser("admin");
  const { t, lang } = await getT();
  const topics = must(await (await db()).from("topics").select("*").order("position")) as Topic[];
  const fields = (row?: Topic) => (
    <>
      <input type="hidden" name="id" value={row?.id ?? ""} />
      <Titles row={row} />
      <div className="grid gap-4 sm:grid-cols-2">
        <GradeSelect value={row?.grade} />
        <Field label={t("Thứ tự", "Order")}><input className="field" type="number" name="position" min={0} max={999} required defaultValue={row?.position ?? topics.length} /></Field>
      </div>
    </>
  );
  return (
    <Page title={t("Chủ đề", "Topics")} intro={t("Bài học và câu hỏi được xếp theo các chủ đề này.", "Lessons and questions are organised under these topics.")}>
      <Section title={t("Thêm chủ đề", "Add a topic")}>
        <div className="card max-w-3xl"><ActionForm action={saveTopic} submit={t("Thêm chủ đề", "Add topic")} reset>{fields()}</ActionForm></div>
      </Section>
      {GRADES.map((g) => (
        <Section key={g} title={`${t("Lớp", "Grade")} ${g}`}>
          <ul className="max-w-3xl space-y-2">
            {topics.filter((x) => x.grade === g).map((x) => (
              <li key={x.id}>
                <details className="card py-3">
                  <summary className="font-semibold">{title(x, lang)}</summary>
                  <div className="mt-4">
                    <ActionForm action={saveTopic} submit={t("Lưu", "Save")}>{fields(x)}</ActionForm>
                    <ActionForm
                      className="mt-4"
                      action={async () => {
                        "use server";
                        return deleteTopic(x.id);
                      }}
                      submit={t("Xóa chủ đề", "Delete topic")}
                      buttonClass="btn btn-danger btn-sm"
                      confirm={t("Xóa chủ đề này?", "Delete this topic?")}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </Page>
  );
}
