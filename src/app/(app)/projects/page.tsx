import Link from "next/link";
import { Badge, Empty, Page } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { now } from "@/lib/clock";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { rubricTotal } from "@/lib/types";

export default async function MiniProjects() {
  await requireUser("student");
  const { t, lang } = await getT();
  const projects = must(
    await (await db()).from("projects").select("id, title_en, title_vi, due_at, rubric, team, submissions(score, graded_at)").order("created_at", { ascending: false }),
  );
  return (
    <Page title="Mini Projects" intro={t("Dùng Toán để tìm hiểu đời sống và trình bày bằng tiếng Anh.", "Use maths to explore real life, and present it in English.")}>
      {projects.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const s = p.submissions[0];
            return (
              <li key={p.id} className="card flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="font-bold">{title(p, lang)}</h2>
                  {s?.graded_at ? <Badge tone="right">{s.score}/{rubricTotal(p.rubric)}</Badge> : s ? <Badge tone="gold">{t("Đã nộp", "Submitted")}</Badge> : p.due_at && Date.parse(p.due_at) < now() ? <Badge tone="wrong">{t("Quá hạn", "Overdue")}</Badge> : <Badge>{t("Chưa nộp", "Not submitted")}</Badge>}
                </div>
                <p className="text-sm text-navy-soft">{p.team ? t("Làm theo nhóm. ", "Group work. ") : ""}{p.due_at ? `${t("Hạn nộp", "Due")} ${fmtDate(p.due_at, lang)}` : t("Không có hạn nộp", "No due date")}</p>
                <Link className="btn btn-sm mt-auto self-start" href={`/projects/${p.id}`}>{t("Mở dự án", "Open project")}</Link>
              </li>
            );
          })}
        </ul>
      ) : <Empty>{t("Chưa có dự án nào dành cho em.", "No projects have been set for you yet.")}</Empty>}
    </Page>
  );
}
