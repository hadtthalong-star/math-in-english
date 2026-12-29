import { TaskList, type Task } from "@/components/teach/task-list";
import { Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export default async function Tasks() {
  await requireUser("student");
  const { t } = await getT();
  const all = must(await (await db()).rpc("my_tasks")) as Task[];
  const [todo, done] = [all.filter((x) => !x.done_at), all.filter((x) => x.done_at)];
  return (
    <Page title={t("Nhiệm vụ", "Tasks")} intro={t("Việc giáo viên giao cho lớp của em.", "What your teachers set for your classes.")}>
      <Section title={t(`Cần làm (${todo.length})`, `To do (${todo.length})`)}>{todo.length ? <TaskList tasks={todo} /> : <Empty>{t("Em đã làm xong mọi nhiệm vụ.", "You have finished every task.")}</Empty>}</Section>
      {done.length > 0 && <Section title={t(`Đã xong (${done.length})`, `Done (${done.length})`)}><TaskList tasks={done} /></Section>}
    </Page>
  );
}
