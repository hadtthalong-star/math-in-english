import { ProgressReport } from "@/components/progress-report";
import { Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export default async function Progress() {
  const user = await requireUser("student");
  const { t } = await getT();
  return <Page title={t("Tiến độ của em", "My progress")}><ProgressReport studentId={user.id} staff={false} /></Page>;
}
