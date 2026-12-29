import Form from "next/form";
import Link from "next/link";
import { removePhrase, savePhrase } from "@/actions/zone";
import { ActionForm } from "@/components/action-form";
import { MathInline } from "@/components/math-text";
import { Speak } from "@/components/speak";
import { Star } from "@/components/teach/star";
import { Badge, Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { textToSpeech } from "@/lib/lesson/speech";
import { db } from "@/lib/supabase/server";
import { favourites, matches, nameOf, placeOf, sections } from "@/lib/teach/bank";
import { isPlan, parsePlan, teacherQuotes } from "@/lib/teach/plan";

const GROUPS: ["assign" | "discuss" | "feedback", string, string][] = [["assign", "Giao nhiệm vụ", "Setting tasks"], ["discuss", "Hỏi đáp", "Questions and discussion"], ["feedback", "Nhận xét", "Feedback"]];
type Phrase = { id: string; owner_id: string | null; category: string; text_en: string; text_vi: string };

export default async function Classroom({ searchParams }: PageProps<"/teacher/classroom">) {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100).trim() : "";
  const fav = sp.fav === "1";
  const supabase = await db();
  const [rows, plans, stars] = await Promise.all([
    supabase.from("phrases").select("id, owner_id, category, text_en, text_vi").order("position").order("created_at").limit(1000).then((r) => must(r) as Phrase[]),
    sections(supabase, ["lesson_plan", "segment_plan"], 0), favourites(supabase),
  ]);
  const quotes = plans.flatMap((s) => (isPlan(s.kind) ? teacherQuotes(parsePlan(s.kind, s.blocks, s.fixes)).map((x) => ({ ...x, s })) : []));
  const editing = typeof sp.edit === "string" ? rows.find((r) => r.id === sp.edit) : undefined;
  const ok = (ref: string, ...text: string[]) => (!q || matches(q, ...text)) && (!fav || stars.has(`phrase:${ref}`));
  return (
    <Page title="Classroom English" intro={t("Mẫu câu dùng trong lớp: giao nhiệm vụ, hỏi đáp và nhận xét.", "Phrases for the classroom: setting tasks, discussion and feedback.")}>
      <Form action="/teacher/classroom" role="search" className="card mb-7 flex flex-wrap items-end gap-3">
        <label className="block min-w-0 flex-1 basis-full sm:basis-0"><span className="label">{t("Tìm kiếm", "Search")}</span><input className="field" type="search" name="q" maxLength={100} defaultValue={q} /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="fav" value="1" className="size-5 accent-navy" defaultChecked={fav} />{t("Chỉ mục yêu thích", "Favourites only")}</label>
        <button className="btn">{t("Tìm", "Search")}</button>
      </Form>
      <div className="grid gap-x-8 lg:grid-cols-[1.7fr_1fr]">
        <div>
          {GROUPS.map(([key, vi, en]) => {
            const own = rows.filter((r) => r.category === key && ok(r.id, r.text_en, r.text_vi));
            const said = quotes.filter((x) => x.category === key && ok(`q:${x.text}`.slice(0, 300), x.text, x.s.lesson_title));
            return (
              <Section key={key} title={t(vi, en)}>
                {own.length + said.length === 0 && <Empty>{t("Không tìm thấy mẫu câu phù hợp.", "No phrase matches.")}</Empty>}
                {own.length > 0 && (
                  <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                    {own.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                        <div className="min-w-0 flex-1 basis-56"><p lang="en" className="font-semibold"><MathInline text={r.text_en} /></p><p lang="vi" className="text-sm text-navy-soft"><MathInline text={r.text_vi} /></p></div>
                        {r.owner_id === user.id && <Badge tone="gold">{t("Của tôi", "Mine")}</Badge>}
                        <Speak text={textToSpeech(r.text_en)} />
                        <Link className="btn btn-line btn-sm" href={`/teacher/classroom?edit=${r.id}#phrase`} aria-label={`${r.owner_id === user.id ? t("Sửa", "Edit") : t("Sửa bản sao", "Edit a copy")}: ${r.text_en}`}>{r.owner_id === user.id ? t("Sửa", "Edit") : t("Sửa bản sao", "Edit a copy")}</Link>
                        <Star on={stars.has(`phrase:${r.id}`)} item={{ kind: "phrase", ref: r.id, title: r.text_en, detail: r.text_vi, href: "/teacher/classroom?fav=1" }} />
                      </li>
                    ))}
                  </ul>
                )}
                {said.length > 0 && (
                  <details className="mt-3" open={!!q || fav}>
                    <summary className="font-semibold">{t(`Lời giáo viên trong kế hoạch bài dạy gốc (${said.length})`, `What teachers say in the original plans (${said.length})`)}</summary>
                    <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white">
                      {said.map((x, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1 basis-56"><p lang="en"><MathInline text={x.text} /></p><p className="text-sm text-navy-soft"><Link className="underline underline-offset-4" href={`/teacher/view/${x.s.id}`}>{nameOf(x.s)}</Link>, {placeOf(x.s, t)}</p></div>
                          <Speak text={textToSpeech(x.text)} />
                          <Star on={stars.has(`phrase:${`q:${x.text}`.slice(0, 300)}`)} item={{ kind: "phrase", ref: `q:${x.text}`.slice(0, 300), title: x.text, detail: nameOf(x.s), href: `/teacher/view/${x.s.id}` }} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </Section>
            );
          })}
          <p className="mb-9 text-sm text-navy-soft">{t("Bộ mẫu câu khởi đầu được soạn cho trang này, không lấy từ bốn tài liệu gốc. Tài liệu gốc không có phần Classroom English riêng.", "The starter phrases were written for this site. The four source documents have no Classroom English section of their own.")}</p>
        </div>
        <div id="phrase" className="scroll-mt-6">
          <Section title={editing ? (editing.owner_id === user.id ? t("Sửa mẫu câu", "Edit the phrase") : t("Sửa bản sao", "Edit a copy")) : t("Thêm mẫu câu của tôi", "Add my own phrase")}>
            <div className="card">
              <ActionForm key={editing?.id} action={savePhrase} submit={t("Lưu mẫu câu", "Save phrase")} reset={!editing}>
                <input type="hidden" name="id" value={editing?.id ?? ""} />
                <Field label={t("Nhóm", "Group")}><select className="field" name="category" defaultValue={editing?.category ?? "assign"}>{GROUPS.map(([k, vi, en]) => <option key={k} value={k}>{t(vi, en)}</option>)}</select></Field>
                <Field label={t("Tiếng Anh", "English")}><textarea lang="en" className="field" name="text_en" rows={3} required maxLength={500} defaultValue={editing?.text_en} /></Field>
                <Field label={t("Tiếng Việt", "Vietnamese")}><textarea lang="vi" className="field" name="text_vi" rows={2} maxLength={500} defaultValue={editing?.text_vi} /></Field>
              </ActionForm>
              {editing && <Link className="link mt-4 inline-block text-sm" href="/teacher/classroom">{t("Thôi sửa", "Stop editing")}</Link>}
              {editing?.owner_id === user.id && <ActionForm className="mt-4" submit={t("Xóa mẫu câu", "Delete phrase")} buttonClass="btn btn-danger btn-sm" confirm={t("Xóa mẫu câu này?", "Delete this phrase?")} action={async () => { "use server"; return removePhrase(editing.id); }} />}
            </div>
          </Section>
        </div>
      </div>
    </Page>
  );
}
