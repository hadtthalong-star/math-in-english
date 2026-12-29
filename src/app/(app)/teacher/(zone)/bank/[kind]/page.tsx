import Link from "next/link";
import { notFound } from "next/navigation";
import { MathInline } from "@/components/math-text";
import { Speak } from "@/components/speak";
import { StatusBadge } from "@/components/teach/bits";
import { BankFilter } from "@/components/teach/filter";
import { Star } from "@/components/teach/star";
import { Badge, Empty, Page } from "@/components/ui";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { blockText } from "@/lib/import/text";
import type { Kind } from "@/lib/import/types";
import { spoken, textToSpeech } from "@/lib/lesson/speech";
import { withIpa } from "@/lib/lesson/load";
import { KIND_LABEL } from "@/lib/materials";
import { db } from "@/lib/supabase/server";
import { favourites, lessonKey, matches, nameOf, placeOf, sections, signsOf, wordsOf, type BankSection } from "@/lib/teach/bank";
import { MODULES } from "@/lib/teach/modules";

const KINDS: Record<string, Kind[]> = { vocabulary: ["vocabulary"], notation: ["notation"], examples: ["worked_examples", "worksheet", "answer_key"], plans: ["lesson_plan"], segments: ["segment_plan"] };
const SIZE = 8;

export default async function Bank({ params, searchParams }: PageProps<"/teacher/bank/[kind]">) {
  await requireUser("teacher", "admin");
  const { kind } = await params;
  const kinds = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
  if (!kinds) notFound();
  const { t } = await getT();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 300) : "");
  const isPlans = kind === "plans" || kind === "segments";
  // There are few plans, so all grades fit on one page; the other banks open on one grade.
  const grade = ["0", "6", "7", "8", "9"].includes(one("grade")) ? Number(one("grade")) : isPlans ? 0 : 6;
  const [q, fav] = [one("q").trim(), one("fav") === "1"];
  const supabase = await db();
  const [all, stars] = await Promise.all([sections(supabase, kinds, grade), favourites(supabase)]);
  const lessons = [...new Map(all.filter((s) => s.kind !== "answer_key").map((s) => [lessonKey(s), `${grade ? "" : `${t("Lớp", "Grade")} ${s.grade}, `}${s.lesson_no ? `${t("Bài", "Lesson")} ${s.lesson_no}. ` : ""}${s.lesson_title || nameOf(s)}`]))].map(([key, label]) => ({ key, label }));
  const lesson = lessons.some((l) => l.key === one("lesson")) ? one("lesson") : "";
  const list = all.filter((s) => !lesson || lessonKey(s) === lesson);

  const head = (s: BankSection) => [s.title, s.lesson_title, placeOf(s, t)];
  type Group = { s: BankSection; words?: Awaited<ReturnType<typeof wordsOf>>; signs?: ReturnType<typeof signsOf> };
  const groups: Group[] = kind === "vocabulary"
    ? list.map((s) => ({ s, words: wordsOf(s).filter((w) => (!q || matches(q, w.term_en, w.meaning_vi, w.example_en, ...head(s))) && (!fav || stars.has(`term:${s.id}#${w.term_en}`))) })).filter((g) => g.words.length)
    : kind === "notation"
      ? list.map((s) => ({ s, signs: signsOf(s).filter((w) => (!q || matches(q, w.sign, w.read, w.ex, ...head(s))) && (!fav || stars.has(`notation:${s.id}#${w.sign}`))) })).filter((g) => g.signs.length)
      : list.filter((s) => (!fav || stars.has(`section:${s.id}`)) && (!q || matches(q, ...head(s), ...s.blocks.map((b) => blockText(b, s.fixes))))).map((s) => ({ s }));
  const size = isPlans ? 30 : kind === "examples" ? 24 : SIZE;
  const pages = Math.max(1, Math.ceil(groups.length / size));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(one("page"))) || 1));
  const shown = groups.slice((page - 1) * size, page * size);
  if (kind === "vocabulary") {
    const known = await withIpa(supabase, shown.flatMap((g) => g.words!));
    let i = 0;
    for (const g of shown) g.words = g.words!.map(() => known[i++]);
  }
  const links = kind === "examples" && shown.length ? new Set(must(await supabase.from("material_links").select("worksheet_id")).map((l) => l.worksheet_id)) : new Set();

  const [, name, vi, en] = MODULES.find(([href]) => href.endsWith(`/${kind}`))!;
  const at = (n: number) => `/teacher/bank/${kind}?${new URLSearchParams({ grade: String(grade), lesson, q, ...(fav && { fav: "1" }), page: String(n) })}`;
  return (
    <Page title={name} intro={t(vi, en)}>
      <BankFilter action={`/teacher/bank/${kind}`} grade={grade} lesson={lesson} q={q} lessons={lessons} fav={fav} />
      {!all.length && !q ? (
        <Empty>{t("Chưa có học liệu loại này. ", "Nothing of this kind has been imported yet. ")}<Link className="link" href="/teacher/materials">{t("Nhập học liệu", "Import materials")}</Link></Empty>
      ) : !shown.length ? <Empty>{t("Không tìm thấy mục phù hợp.", "Nothing matches.")}</Empty> : kind === "vocabulary" || kind === "notation" ? (
        shown.map(({ s, words, signs }) => (
          <section key={s.id} className="mb-9">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-bold"><Link className="hover:underline" href={`/teacher/view/${s.id}`} lang="en">{s.lesson_title || nameOf(s)}</Link><span className="block text-sm font-normal text-navy-soft">{placeOf(s, t)}</span></h2>
              <StatusBadge s={s} />
              <Link className="btn btn-line btn-sm ml-auto" href={`/teacher/present?section=${s.id}`}>{t("Trình chiếu", "Present")}</Link>
            </div>
            <div className="table-wrap"><table className="table">
              {words ? (
                <>
                  <thead><tr><th>{t("Thuật ngữ", "Term")}</th><th>{t("Nghĩa", "Meaning")}</th><th>{t("Câu ví dụ", "Example")}</th><th>{t("Nghe", "Listen")}</th><th><span className="sr-only">{t("Yêu thích", "Favourite")}</span></th></tr></thead>
                  <tbody>{words.map((w, i) => (
                    <tr key={i}>
                      <td lang="en"><strong><MathInline text={w.term_en} /></strong>{w.ipa && <span className="block text-navy-soft">{w.ipa}</span>}</td>
                      <td lang="vi"><MathInline text={w.meaning_vi} /></td><td lang="en"><MathInline text={w.example_en} /></td>
                      <td><Speak text={spoken(w.term_en)} /></td>
                      <td><Star on={stars.has(`term:${s.id}#${w.term_en}`)} item={{ kind: "term", ref: `${s.id}#${w.term_en}`.slice(0, 300), title: w.term_en, detail: w.meaning_vi, href: `/teacher/view/${s.id}` }} /></td>
                    </tr>
                  ))}</tbody>
                </>
              ) : (
                <>
                  <thead><tr><th>{t("Kí hiệu", "Notation")}</th><th>{t("Cách đọc", "How to read it")}</th><th>{t("Nghe", "Listen")}</th><th><span className="sr-only">{t("Yêu thích", "Favourite")}</span></th></tr></thead>
                  <tbody lang="en">{signs!.map((w, i) => (
                    <tr key={i}>
                      <td className="text-lg"><MathInline text={w.sign} /></td><td><MathInline text={w.read} />{w.ex && <span className="block text-navy-soft"><MathInline text={w.ex} /></span>}</td>
                      <td><Speak text={textToSpeech(w.read)} /></td>
                      <td><Star on={stars.has(`notation:${s.id}#${w.sign}`)} item={{ kind: "notation", ref: `${s.id}#${w.sign}`.slice(0, 300), title: w.sign, detail: w.read, href: `/teacher/view/${s.id}` }} /></td>
                    </tr>
                  ))}</tbody>
                </>
              )}
            </table></div>
          </section>
        ))
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map(({ s }) => (
            <li key={s.id} className="card flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><Link className="link text-lg" lang="en" href={`/teacher/view/${s.id}`}>{nameOf(s)}</Link><p className="mt-1 text-sm text-navy-soft">{placeOf(s, t)}{s.lesson_title && s.lesson_title !== nameOf(s) ? `: ${s.lesson_title}` : ""}</p></div>
                <Star on={stars.has(`section:${s.id}`)} item={{ kind: "section", ref: s.id, title: nameOf(s), detail: `${t(...KIND_LABEL[s.kind])}, ${placeOf(s, t)}`, href: `/teacher/view/${s.id}` }} />
              </div>
              <p className="flex flex-wrap gap-2"><Badge tone="gold">{t(...KIND_LABEL[s.kind])}</Badge><StatusBadge s={s} />{s.kind === "worksheet" && (links.has(s.id) ? <Badge tone="right">{t("Có đáp án", "Has answers")}</Badge> : <Badge tone="wrong">{t("Chưa nối đáp án", "No answers linked")}</Badge>)}</p>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label={t("Trang", "Pages")} className="mt-8 flex flex-wrap items-center gap-3">
          {page > 1 && <Link className="btn btn-line btn-sm" href={at(page - 1)}>{t("Trang trước", "Previous")}</Link>}
          <span className="text-sm">{t(`Trang ${page} / ${pages}`, `Page ${page} of ${pages}`)}</span>
          {page < pages && <Link className="btn btn-line btn-sm" href={at(page + 1)}>{t("Trang sau", "Next")}</Link>}
        </nav>
      )}
    </Page>
  );
}
