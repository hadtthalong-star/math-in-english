import Link from "next/link";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { STEP_LABEL, type Step } from "@/lib/lesson/steps";
import { Badge } from "../ui";

export type Task = { id: string; kind: "lesson" | "worksheet"; title: string; note: string; lesson_id: string | null; step: Step | null; class_name: string; due_at: string | null; done_at: string | null; feedback: string };
export async function TaskList({ tasks }: { tasks: Task[] }) {
  const { t, lang } = await getT();
  const now = new Date().toISOString();
  return (
    <ul className="space-y-3">
      {tasks.map((x) => (
        <li key={x.id} className="card flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-semibold" lang="en">{x.title}</p>
            <p className="text-sm text-navy-soft">{x.kind === "worksheet" ? t("Phiếu bài tập", "Worksheet") : x.step ? t(...STEP_LABEL[x.step]) : t("Cả bài học", "The whole lesson")}, {x.class_name}{x.due_at && `. ${t("Hạn", "Due")} ${fmtDate(x.due_at, lang)}`}</p>
            {x.note && <p className="mt-1 text-sm whitespace-pre-line">{x.note}</p>}
            {x.feedback && <p className="mt-2 rounded-lg bg-gold-soft px-3 py-2 text-sm whitespace-pre-line"><strong>{t("Nhận xét của giáo viên", "Your teacher’s comment")}: </strong>{x.feedback}</p>}
          </div>
          {x.done_at ? <Badge tone="right">{t("Đã xong", "Done")}</Badge> : x.due_at && x.due_at < now && <Badge tone="wrong">{t("Quá hạn", "Overdue")}</Badge>}
          <Link className={`btn btn-sm ${x.done_at ? "btn-line" : ""}`} href={x.kind === "worksheet" ? `/tasks/${x.id}` : `/lessons/${x.lesson_id}${x.step ? `?step=${x.step}` : ""}`}>{x.done_at ? t("Xem lại", "Review") : t("Làm bài", "Start")}</Link>
        </li>
      ))}
    </ul>
  );
}
