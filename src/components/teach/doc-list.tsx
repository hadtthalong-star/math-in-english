import Link from "next/link";
import { getT } from "@/lib/i18n";
import { fmtDate } from "@/lib/lang";
import { Badge } from "../ui";
import { DOC_KIND, type DocRow } from "./bits";
import { Star } from "./star";

export async function DocList({ docs, stars }: { docs: DocRow[]; stars: Set<string> }) {
  const { t, lang } = await getT();
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {docs.map((d) => (
        <li key={d.id} className="card">
          <div className="flex items-start justify-between gap-2">
            <Link className="link text-lg wrap-anywhere" href={`/teacher/docs/${d.id}`}>{d.title}</Link>
            <Star on={stars.has(`doc:${d.id}`)} item={{ kind: "doc", ref: d.id, title: d.title, detail: `${t(...DOC_KIND[d.kind])}, ${t("Lớp", "Grade")} ${d.grade}`, href: `/teacher/docs/${d.id}` }} />
          </div>
          <p className="mt-2 flex flex-wrap gap-2"><Badge tone="gold">{t(...DOC_KIND[d.kind])}</Badge><Badge>{t("Lớp", "Grade")} {d.grade}</Badge>{d.ai && <Badge>{t("Nháp do AI soạn", "Drafted by AI")}</Badge>}{d.kind === "worksheet" && (d.approved_at ? <Badge tone="right">{t("Đã duyệt", "Approved")}</Badge> : <Badge>{t("Chưa duyệt", "Not approved")}</Badge>)}</p>
          <p className="mt-2 text-sm text-navy-soft">{d.source_label && `${t("Nguồn", "Source")}: ${d.source_label}. `}{t("Sửa lúc", "Edited")} {fmtDate(d.updated_at, lang)}</p>
        </li>
      ))}
    </ul>
  );
}
