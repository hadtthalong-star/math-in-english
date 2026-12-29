import Link from "next/link";
import { Badge, Empty, Page } from "@/components/ui";
import type { LogStep } from "@/actions/zone";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

type Row = { id: string; title: string; grade: number; taught_on: string; finished_at: string | null; steps: LogStep[]; class: { name: string } | null; teacher: { full_name: string } | null };
export default async function Log() {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const rows = must(await (await db()).from("teach_log").select("id, title, grade, taught_on, finished_at, steps, class:classes(name), teacher:profiles!teacher_id(full_name)").order("taught_on", { ascending: false }).order("created_at", { ascending: false }).limit(500)) as unknown as Row[];
  return (
    <Page title={t("Nhật ký dạy học", "Teaching record")} intro={t("Ghi nhận từng bước đã dạy, thời gian thực tế và phần Teacher Reflection. Quản trị viên của trường cũng xem được.", "Steps taught, real timing and Teacher Reflection. School administrators can read it too.")}>
      {rows.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>{t("Ngày", "Date")}</th><th>{t("Kế hoạch", "Plan")}</th><th>{t("Lớp", "Class")}</th>{user.role === "admin" && <th>{t("Giáo viên", "Teacher")}</th>}<th>{t("Bước đã dạy", "Steps taught")}</th><th>{t("Trạng thái", "Status")}</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap">{r.taught_on.split("-").reverse().join("/")}</td><td><Link className="link" href={`/teacher/log/${r.id}`}>{r.title}</Link></td><td>{r.class?.name ?? "–"}</td>{user.role === "admin" && <td>{r.teacher?.full_name}</td>}
              <td>{r.steps.filter((s) => s.done).length}/{r.steps.length}</td><td>{r.finished_at ? <Badge tone="right">{t("Đã hoàn thành", "Finished")}</Badge> : <Badge tone="gold">{t("Đang dạy", "In progress")}</Badge>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <Empty>{t("Chưa có tiết nào. Mở một giáo án rồi chọn “Dạy theo kế hoạch này”.", "Nothing yet. Open a plan and choose “Teach this plan”.")}</Empty>}
    </Page>
  );
}
