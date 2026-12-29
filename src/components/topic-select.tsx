import { must } from "@/lib/action";
import { getT } from "@/lib/i18n";
import { title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { GRADES } from "@/lib/types";
import { Field } from "./ui";

export async function TopicSelect({ value }: { value?: string }) {
  const { t, lang } = await getT();
  const topics = must(await (await db()).from("topics").select("*").order("grade").order("position"));
  return (
    <Field label={t("Chủ đề", "Topic")}>
      <select className="field" name="topic_id" required defaultValue={value ?? ""}>
        <option value="" disabled>{t("Chọn chủ đề", "Choose a topic")}</option>
        {GRADES.map((g) => (
          <optgroup key={g} label={`${t("Lớp", "Grade")} ${g}`}>
            {topics.filter((x) => x.grade === g).map((x) => <option key={x.id} value={x.id}>{title(x, lang)}</option>)}
          </optgroup>
        ))}
      </select>
    </Field>
  );
}
