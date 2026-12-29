import { notFound } from "next/navigation";
import { Deck } from "@/components/teach/deck";
import { Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { withIpa } from "@/lib/lesson/load";
import { splitExamples } from "@/lib/lesson/source";
import { spoken, textToSpeech } from "@/lib/lesson/speech";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { nameOf, section, signsOf, wordsOf, type BankSection } from "@/lib/teach/bank";
import { imagePaths, isPlan, parsePlan, toPieces } from "@/lib/teach/plan";
import { exampleSlides, notationSlides, planSlides, sheetSlides, splitPieces, wordSlides, type Slide } from "@/lib/teach/slides";

type Client = Awaited<ReturnType<typeof db>>;
async function slidesOf(supabase: Client, s: BankSection): Promise<Slide[]> {
  if (isPlan(s.kind)) return planSlides(parsePlan(s.kind, s.blocks, s.fixes, s.assets));
  if (s.kind === "vocabulary") return wordSlides(await withIpa(supabase, wordsOf(s)), spoken);
  if (s.kind === "notation") { const signs = signsOf(s); if (signs.length) return notationSlides(signs, textToSpeech); }
  if (s.kind === "worked_examples") { const list = splitExamples(s.blocks, s.fixes); if (list) return exampleSlides(list, s.fixes, s.assets); }
  const { open, away } = splitPieces(toPieces(s.blocks, s.fixes, s.assets));
  return [...planSlides([{ key: "body", title: nameOf(s), group: "", pieces: open }]), ...(away.length ? planSlides([{ key: "notes", title: nameOf(s), group: "", pieces: away }]) : [])];
}

export default async function Present({ searchParams }: PageProps<"/teacher/present">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const sp = await searchParams;
  const supabase = await db();
  let title: string, slides: Slide[], back: string;
  if (typeof sp.doc === "string") {
    const { data: d } = await supabase.from("teacher_docs").select("title, kind, content").eq("id", sp.doc).maybeSingle();
    if (!d) notFound();
    [title, back] = [d.title, `/teacher/docs/${sp.doc}`];
    slides = isPlan(d.kind) ? planSlides(d.content.parts) : [...(d.content.intro.trim() ? planSlides([{ key: "intro_text", title: d.title, group: "", pieces: [{ text: d.content.intro }] }]) : []), ...sheetSlides(d.content.questions, d.content.lang === "bilingual")];
  } else {
    const s = await section(supabase, String(sp.section ?? ""));
    if (!s || s.kind === "answer_key") notFound();
    [title, back] = [nameOf(s), `/teacher/view/${s.id}`];
    slides = await slidesOf(supabase, s);
  }
  return <Page title={`${t("Trình chiếu", "Present")}: ${title}`}><Deck slides={slides} urls={await assetUrls(supabase, imagePaths(slides))} back={back} /></Page>;
}
