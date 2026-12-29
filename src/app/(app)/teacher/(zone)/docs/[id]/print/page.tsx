import Link from "next/link";
import { notFound } from "next/navigation";
import { MathInline } from "@/components/math-text";
import { PrintButton } from "@/components/teach/print-button";
import { grouped, Pieces, Rich } from "@/components/teach/rich";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { imagePaths, isPlan, type PlanPart } from "@/lib/teach/plan";
import type { SheetContent } from "@/lib/teach/schema";
import { originText } from "@/lib/teach/docx";
import { answerText, optionTexts } from "@/lib/teach/slides";
import { SHEETS, type StoredSpec } from "@/lib/teach/studio";

/** The browser offers the title of the page as the name of the PDF. */
export async function generateMetadata({ params, searchParams }: PageProps<"/teacher/docs/[id]/print">) {
  await requireUser("teacher", "admin");
  const { data } = await (await db()).from("teacher_docs").select("title").eq("id", (await params).id).maybeSingle();
  return { title: data ? `${data.title}${(await searchParams).key === "1" ? " - Answer key" : ""}` : "Print" };
}

export default async function PrintDoc({ params, searchParams }: PageProps<"/teacher/docs/[id]/print">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  const key = (await searchParams).key === "1";
  const supabase = await db();
  const { data: d } = await supabase.from("teacher_docs").select("title, kind, grade, content, spec, approved_at").eq("id", id).maybeSingle();
  if (!d) notFound();
  const urls = await assetUrls(supabase, imagePaths(d.content));
  const plan = isPlan(d.kind);
  const sheet = d.content as SheetContent, both = sheet.lang === "bilingual", spec = d.spec as StoredSpec;
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap gap-3 print:hidden">
        <PrintButton label={t("In hoặc lưu PDF", "Print or save as PDF")} />
        {!plan && <Link className="btn btn-line" href={`/teacher/docs/${id}/print${key ? "" : "?key=1"}`}>{key ? t("Bản cho học sinh", "Student version") : t("Bản kèm đáp án", "Version with answers")}</Link>}
        <Link className="btn btn-line" href={`/teacher/docs/${id}`}>{t("Quay lại", "Back")}</Link>
      </div>
      <article lang="en" className="card print:border-0 print:p-0">
        {!plan && <p className="mb-4 flex justify-between gap-4 border-b border-line pb-2 text-sm"><strong>UK Academy Hạ Long</strong><span>Grade {d.grade}{spec.sheet && `. ${SHEETS[spec.sheet][1]}`}</span></p>}
        <h1 className="text-2xl font-extrabold">{d.title}{key && !plan ? ": Answer key" : ""}</h1>
        {!plan && !d.approved_at && <p className="mt-2 font-bold text-wrong">DRAFT: not approved by the teacher yet</p>}
        {plan ? grouped((d.content as { parts: PlanPart[] }).parts).map((g, i) => (
          <section key={i} className="mt-6">
            {g.group && <h2 className="mb-3 border-b-2 border-gold pb-1 font-bold">{g.group}</h2>}
            {g.parts.map((p) => <div key={p.key} className="mb-5"><h3 className="mb-1 font-bold">{p.title}</h3><Pieces pieces={p.pieces} urls={urls} /></div>)}
          </section>
        )) : (
          <>
            {!key && <p className="mt-4">Name: __________________________ Class: _________ Date: _________</p>}
            {sheet.intro && !key && <div className="mt-4"><Rich text={sheet.intro} urls={urls} /></div>}
            <ol className="mt-6 space-y-6">
              {sheet.questions.map((q, i) => (
                <li key={i} className="break-inside-avoid">
                  <p className="font-bold">Question {i + 1}</p>
                  {key ? <div><Rich text={`${q.type === "mcq" && q.answer ? `**${"ABCDEF"[Number(q.answer)]}.** ` : ""}${answerText(q) || "No answer yet"}`} urls={urls} />{q.explanation && q.explanation !== answerText(q) && <div className="text-navy-soft"><Rich text={q.explanation} urls={urls} /></div>}{originText(q) && <p className="mt-1 text-xs text-navy-soft italic">{originText(q)}</p>}</div> : (
                    <>
                      <Rich text={q.prompt} urls={urls} />
                      {both && q.prompt_vi && <div lang="vi" className="mt-1 text-navy-soft italic"><Rich text={q.prompt_vi} /></div>}
                      {q.type === "mcq" && <ul className="mt-2 grid gap-1 sm:grid-cols-2">{(both ? optionTexts(q) : q.options).map((o, n) => <li key={n}><strong>{"ABCDEF"[n]}.</strong> <MathInline text={o} /></li>)}</ul>}
                      {q.type === "truefalse" ? <p className="mt-2">☐ True &nbsp; ☐ False</p> : q.type !== "mcq" && <p className={`mt-2 ${q.type === "open" ? "h-28" : ""}`}>Answer: ____________________ {q.unit}</p>}
                    </>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </article>
    </main>
  );
}
