import Link from "next/link";
import { Badge, Empty, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { fmtDate, title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { isKind, KIND, KINDS, type TestKind } from "@/lib/tests";

type Row = { id: string; title_en: string; title_vi: string; kind: TestKind; grade: number; class_id: string | null; closes_at: string | null; published: boolean; class: { name: string } | null; test_questions: [{ count: number }]; attempts: { submitted_at: string | null; marked_at: string | null }[] };

export default async function TeacherTests({ searchParams }: PageProps<"/teacher/tests">) {
  await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const { kind } = await searchParams;
  let q = (await db()).from("tests").select("id, title_en, title_vi, kind, grade, class_id, closes_at, published, class:classes(name), test_questions(count), attempts(submitted_at, marked_at)").order("created_at", { ascending: false }).limit(500);
  if (isKind(kind)) q = q.eq("kind", kind);
  const rows = must(await q) as unknown as Row[];
  return (
    <Page title="Test Center" action={<Link className="btn btn-line" href="/teacher/questions">{t("Ngân hàng câu hỏi", "Question bank")}</Link>}>
      <Section title={t("Tạo bài kiểm tra", "Create a test")}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {KINDS.map((k) => <li key={k}><Link href={`/teacher/tests/new?kind=${k}`} className="block h-full rounded-xl border border-line bg-white p-4 hover:border-navy"><span className="block font-bold">{KIND[k].name}</span><span className="mt-1 block text-sm text-navy-soft">{t(KIND[k].vi, KIND[k].en)}</span></Link></li>)}
        </ul>
      </Section>
      <Section title={t("Các bài đã tạo", "All tests")}>
        <nav aria-label={t("Loại bài kiểm tra", "Kind of test")} className="mb-4 flex flex-wrap gap-2">
          <Link href="/teacher/tests" aria-current={isKind(kind) ? undefined : "page"} className={`btn btn-sm ${isKind(kind) ? "btn-line" : ""}`}>{t("Tất cả", "All")}</Link>
          {KINDS.map((k) => <Link key={k} href={`/teacher/tests?kind=${k}`} aria-current={k === kind ? "page" : undefined} className={`btn btn-sm ${k === kind ? "" : "btn-line"}`}>{KIND[k].name}</Link>)}
        </nav>
        {rows.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t("Bài kiểm tra", "Test")}</th><th>{t("Loại", "Kind")}</th><th>{t("Giao cho", "Set for")}</th><th>{t("Hạn nộp", "Due")}</th><th>{t("Số câu", "Questions")}</th><th>{t("Lượt làm", "Attempts")}</th><th>{t("Trạng thái", "Status")}</th></tr></thead>
              <tbody>
                {rows.map((x) => {
                  const waiting = x.attempts.filter((a) => a.submitted_at && !a.marked_at).length;
                  return (
                    <tr key={x.id}>
                      <td><Link className="link" href={`/teacher/tests/${x.id}`}>{title(x, lang)}</Link></td>
                      <td className="whitespace-nowrap">{KIND[x.kind].name}</td>
                      <td>{x.class_id ? (x.class?.name ?? t("Lớp khác", "Another class")) : `${t("Cả khối", "All of Grade")} ${x.grade}`}</td>
                      <td>{fmtDate(x.closes_at, lang) || "–"}</td>
                      <td>{x.test_questions[0].count}</td>
                      <td>{x.attempts.length}{waiting > 0 && <> <Badge tone="gold">{t(`${waiting} chờ chấm`, `${waiting} to mark`)}</Badge></>}</td>
                      <td>{x.published ? <Badge tone="right">{t("Đã công bố", "Published")}</Badge> : <Badge>{t("Bản nháp", "Draft")}</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty>{t("Chưa có bài kiểm tra nào.", "There are no tests yet.")}</Empty>}
      </Section>
    </Page>
  );
}
