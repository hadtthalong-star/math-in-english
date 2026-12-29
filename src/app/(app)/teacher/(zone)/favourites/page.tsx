import Link from "next/link";
import { MathInline } from "@/components/math-text";
import { Star } from "@/components/teach/star";
import { Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { Favourite } from "@/actions/zone";

export default async function Favourites() {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const rows = must(await (await db()).from("favourites").select("kind, ref, title, detail, href").order("created_at", { ascending: false }).limit(1000)) as Favourite[];
  const groups: [Favourite["kind"], string][] = [["doc", t("Bản của tôi", "My copies")], ["section", t("Giáo án, ví dụ và phiếu bài tập", "Plans, examples and worksheets")], ["term", t("Từ vựng", "Vocabulary")], ["notation", t("Cách đọc kí hiệu", "Notation")], ["phrase", "Classroom English"]];
  return (
    <Page title={t("Yêu thích", "Favourites")}>
      {!rows.length && <Empty>{t("Chưa có mục nào. Bấm ngôi sao cạnh từ vựng, mẫu câu hoặc giáo án để lưu vào đây.", "Nothing saved yet. Press the star beside a term, phrase or plan.")}</Empty>}
      {groups.map(([kind, label]) => {
        const list = rows.filter((r) => r.kind === kind);
        return list.length > 0 && (
          <Section key={kind} title={`${label} (${list.length})`}>
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {list.map((r) => <li key={r.ref} className="flex items-center gap-3 px-4 py-3"><div className="min-w-0 flex-1 wrap-anywhere"><Link className="font-semibold underline-offset-4 hover:underline" href={r.href}><MathInline text={r.title} /></Link><p className="text-sm text-navy-soft"><MathInline text={r.detail} /></p></div><Star on item={r} /></li>)}
            </ul>
          </Section>
        );
      })}
    </Page>
  );
}
