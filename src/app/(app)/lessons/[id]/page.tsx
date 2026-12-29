import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { finishStep, startLessonTest } from "@/actions/lesson";
import { ActionForm } from "@/components/action-form";
import { Bilingual } from "@/components/bilingual";
import { Flashcards } from "@/components/flashcards";
import { ItemCard, type Hint } from "@/components/lesson/item-card";
import { LessonTest } from "@/components/lesson/lesson-test";
import { exerciseOf, PracticeSheet, type Answers } from "@/components/lesson/practice-sheet";
import { Sentences } from "@/components/lesson/sentences";
import { Solver } from "@/components/lesson/solver";
import { TestResult, type AttemptRow } from "@/components/lesson/test-result";
import { ViSwitch } from "@/components/lesson/vi-switch";
import { MaterialView } from "@/components/material-view";
import { MathInline, MathText } from "@/components/math-text";
import { Speak } from "@/components/speak";
import { Badge, Empty, Page, Section } from "@/components/ui";
import { WordList } from "@/components/word-list";
import { must } from "@/lib/action";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { itemsOf } from "@/lib/import/classify";
import { blockText } from "@/lib/import/text";
import type { Kind } from "@/lib/import/types";
import { fmtDate, viTitle } from "@/lib/lang";
import { shuffle } from "@/lib/lesson/generate";
import { outlines, withIpa, type LessonSection } from "@/lib/lesson/load";
import { splitExamples } from "@/lib/lesson/source";
import { formulasIn, textToSpeech } from "@/lib/lesson/speech";
import { ITEM_COLUMNS, STEP_LABEL, STEPS, type Item, type Step } from "@/lib/lesson/steps";
import { assetUrls } from "@/lib/asset-urls";
import { db } from "@/lib/supabase/server";
import { outOfTen } from "@/lib/types";

const text = (v: unknown) => String(v ?? "");

export default async function Lesson({ params, searchParams }: PageProps<"/lessons/[id]">) {
  const user = await requireUser();
  const { t, lang } = await getT();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await db();
  const { data: lesson } = await supabase.from("lessons").select("*, topic:topics(id, grade), vocabulary(*)").eq("id", id).order("position", { referencedTable: "vocabulary" }).maybeSingle();
  if (!lesson) notFound();
  const student = user.role === "student";
  const { open, done } = (await outlines(supabase, [id])).get(id)!;
  const step: Step = STEPS.find((s) => s === query.step) ?? open.find((s) => !done.includes(s)) ?? open[0] ?? "objectives";
  const next = open.find((s) => STEPS.indexOf(s) > STEPS.indexOf(step)) ?? null;
  const [r1, r2, r3, r4] = await Promise.all([
    supabase.from("material_sections").select("id, kind, blocks, fixes, assets, source_label").eq("lesson_id", id).eq("published", true).order("position"),
    supabase.from("lesson_items").select(ITEM_COLUMNS).eq("lesson_id", id).eq("approved", true).order("position"),
    supabase.from("lesson_answers").select("item_id, response, correct").eq("lesson_id", id).eq("student_id", user.id).order("id"),
    supabase.from("lesson_writing").select("ref, content").eq("lesson_id", id).eq("student_id", user.id),
  ]);
  const sections = must(r1) as LessonSection[];
  const items = must(r2) as Item[];
  const answers: Answers = new Map(must(r3).map((a) => [a.item_id, { response: a.response, correct: a.correct }]));
  const writing = new Map(must(r4).map((w) => [w.ref, w.content as string]));
  const of = (...kinds: Kind[]) => sections.filter((s) => kinds.includes(s.kind));
  const shown = { objectives: of("objective"), words: of("vocabulary"), notation: of("notation"), sentences: of("expressions"), paragraph: of("useful_language", "worked_examples"), practice: of("worksheet"), test: of("worksheet") }[step];
  const [urls, translations, words] = await Promise.all([
    assetUrls(supabase, shown.flatMap((s) => s.assets)),
    shown.length ? supabase.from("section_translations").select("section_id, lines, ai").eq("approved", true).in("section_id", shown.map((s) => s.id)).then(must) : [],
    step === "words" ? withIpa(supabase, lesson.vocabulary) : lesson.vocabulary,
  ]);
  const vi = Object.fromEntries(translations.map((x) => [x.section_id, x.lines as Record<string, string>]));
  const view = (s: LessonSection) => ({ fixes: s.fixes, urls, vi: vi[s.id] });
  const sample = !student;
  const editable = sample && (user.role === "admin" || lesson.created_by === user.id);

  const rows = (s: LessonSection) => itemsOf(s.kind, s.blocks, s.fixes).map((x) => ({ en: text(x.en), vi: text(x.vi) || vi[s.id]?.[text(x.at)] })).filter((x) => x.en);
  // A lesson without a notation part still has formulas worth reading aloud.
  const formulas = step === "notation" && !shown.length ? formulasIn(of("expressions", "worked_examples").flatMap((s) => s.blocks.map((b) => blockText(b, s.fixes)))) : [];
  const original = (s: LessonSection) => (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-semibold text-navy-soft">{t("Xem trang tài liệu gốc", "See the original page")}</summary>
      <div className="card mt-2"><MaterialView blocks={s.blocks} {...view(s)} /></div>
    </details>
  );
  const hintFor = (i: Item): Hint => {
    const back = (s: Step, vi: string, en: string): Hint => ({ words: [], href: `/lessons/${id}?step=${s}`, link: t(vi, en) });
    if (i.step === "words") return { words: [], text: words.find((w: { term_en: string }) => i.prompt_en.includes(`**${w.term_en.replaceAll("*", "")}**`))?.example_en };
    if (i.step === "sentences") return back("words", "Xem lại bảng từ vựng", "Look back at the word list");
    if (i.step === "notation" && !shown.length) return { words: [] };
    if (i.step === "notation") return { words: [], text: t("Đọc lại bảng kí hiệu phía trên.", "Read the notation table above again.") };
    return { words: [] };
  };
  const quiz = (s: Step, vi: string, en: string) => {
    const own = items.filter((i) => i.step === s && i.exercise === null);
    return own.length > 0 && (
      <Section title={t(vi, en)}>
        <div className="grid items-start gap-4 lg:grid-cols-2">{own.map((i, n) => <ItemCard key={i.id} item={i} prompt heading={`${t("Câu", "Question")} ${n + 1}`} hint={hintFor(i)} before={answers.get(i.id)} preview={sample} />)}</div>
      </Section>
    );
  };

  let body: React.ReactNode = null;
  if (!open.includes(step))
    body = <Empty>{step === "test" ? t("Bài này chưa có câu hỏi kiểm tra được giáo viên duyệt.", "No test questions have been approved for this lesson yet.") : t("Tài liệu gốc của bài này không có phần này.", "The source for this lesson does not include this part.")}{" "}
      {step === "practice" && student && <Link className="link" href={`/practice?grade=${lesson.topic.grade}&topic=${lesson.topic.id}`}>{t("Luyện câu hỏi của cả chương", "Practise questions for the whole chapter")}</Link>}</Empty>;
  else if (step === "objectives")
    body = <>{shown.map((s) => <div key={s.id} className="card mb-6"><MaterialView blocks={s.blocks} {...view(s)} /></div>)}</>;
  else if (step === "words")
    body = (
      <>
        {words.length > 0 && (
          <div className="grid gap-x-8 lg:grid-cols-[1.4fr_1fr]">
            <Section title={t("Từ vựng", "Vocabulary")}><WordList words={words} /></Section>
            <Section title={t("Thẻ ghi nhớ", "Flashcards")}><Flashcards words={words} /></Section>
          </div>
        )}
        {quiz("words", "Kiểm tra nhanh", "Quick check")}
      </>
    );
  else if (step === "notation")
    body = (
      <>
        {shown.map((s) => {
          const list = itemsOf("notation", s.blocks, s.fixes);
          return (
            <Section key={s.id} title={t("Kí hiệu và cách đọc", "Symbols and how to read them")}>
              {list.length ? (
                <>
                  <div className="table-wrap"><table className="table">
                    <thead><tr><th>{t("Kí hiệu", "Notation")}</th><th>{t("Cách đọc", "How to read it")}</th><th>{t("Nghe", "Listen")}</th></tr></thead>
                    <tbody lang="en">{list.map((n, i) => (
                      <tr key={i}>
                        <td className="text-lg whitespace-pre-line"><MathInline text={text(n.notation)} /></td>
                        <td className="whitespace-pre-line"><MathInline text={text(n.read)} />{n.ex ? <span className="block text-navy-soft"><MathInline text={text(n.ex)} /></span> : null}</td>
                        <td><Speak text={textToSpeech(text(n.read))} /></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                  {original(s)}
                </>
              ) : <div className="card"><MaterialView blocks={s.blocks} {...view(s)} /></div>}
            </Section>
          );
        })}
        {!shown.length && formulas.length > 0 && (
          <Section title={t("Công thức trong bài và cách đọc", "Formulas in this lesson and how to read them")}>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t("Công thức", "Formula")}</th><th>{t("Cách đọc", "How to read it")}</th><th>{t("Nghe", "Listen")}</th></tr></thead>
              <tbody lang="en">{formulas.map((f) => <tr key={f.tex}><td className="text-lg"><MathInline text={`$${f.tex}$`} /></td><td>{f.read}</td><td><Speak text={f.read} /></td></tr>)}</tbody>
            </table></div>
          </Section>
        )}
        {quiz("notation", "Em đọc thế nào?", "How do you read it?")}
      </>
    );
  else if (step === "sentences")
    body = (
      <>
        {shown.map((s) => (
          <Section key={s.id} title={t("Mẫu câu và luyện nói", "Sentence patterns and speaking")}>
            <p className="mb-3 max-w-prose text-navy-soft">{t("Nghe mẫu, ghi âm rồi nghe lại để so sánh. Bản ghi chỉ nằm trên máy của em, không gửi đi đâu.", "Listen, record yourself, then compare. The recording stays on your device and is not sent anywhere.")}</p>
            {rows(s).length ? <><Sentences rows={rows(s)} />{original(s)}</> : <div className="card"><MaterialView blocks={s.blocks} {...view(s)} /></div>}
          </Section>
        ))}
        {quiz("sentences", "Điền từ vào câu", "Complete the sentences")}
      </>
    );
  else if (step === "paragraph") {
    const language = of("useful_language");
    const starters = [...new Set([...language, ...of("expressions")].flatMap(rows).map((r) => r.en.replaceAll("**", "").split(/…|\.{3}|_{2,}/)).filter((p) => p.length > 1 && !p[0].includes("$") && p[0].trim().split(/\s+/).length > 1 && p[0].length < 70).map((p) => p[0].trim()))].slice(0, 8);
    body = (
      <>
        {(lesson.content_en || lesson.content_vi || lesson.video_url) && (
          <article className="card mb-9">
            <Bilingual en={<MathText lang="en" text={lesson.content_en} />} vi={<MathText lang="vi" text={lesson.content_vi} />} />
            {lesson.video_url && <p className="mt-6"><a className="link" href={lesson.video_url} target="_blank" rel="noopener noreferrer">{t("Xem video của bài học", "Watch the lesson video")}</a></p>}
          </article>
        )}
        {language.map((s) => (
          <Section key={s.id} title={t("Ngôn ngữ hữu ích", "Useful language")}>
            {rows(s).length ? <><Sentences rows={rows(s)} />{original(s)}</> : <div className="card"><MaterialView blocks={s.blocks} {...view(s)} /></div>}
          </Section>
        ))}
        {of("worked_examples").map((s) => {
          const examples = splitExamples(s.blocks, s.fixes);
          return (
            <Section key={s.id} title={t("Ví dụ có lời giải", "Worked examples")}>
              {examples ? (
                <div className="space-y-6">
                  {examples.map((e) => {
                    const plain = e.solution.length >= 3 && e.solution.length <= 8 && e.solution.every((b) => b.k === "p");
                    return (
                      <div key={e.ref} className="card">
                        <MaterialView blocks={e.problem} {...view(s)} />
                        {e.solution.length > 0 && (
                          <Solver
                            lessonId={id} at={e.ref} saved={writing.get(e.ref) ?? ""} starters={starters} preview={sample}
                            steps={e.solution.map((b) => ({ key: blockText(b, s.fixes).trim(), node: <MaterialView blocks={[b]} {...view(s)} /> }))}
                            mixed={plain ? shuffle(e.solution.map((_, i) => i), e.ref) : []}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="card">
                  <MaterialView blocks={s.blocks} {...view(s)} />
                  <Solver lessonId={id} at={s.id} saved={writing.get(s.id) ?? ""} starters={starters} steps={[]} mixed={[]} preview={sample} />
                </div>
              )}
            </Section>
          );
        })}
        {quiz("paragraph", "Đọc hiểu", "Reading comprehension")}
      </>
    );
  } else if (step === "practice")
    body = (
      <>
        {shown.map((s) => (
          <div key={s.id} className="mb-9">
            <PracticeSheet lessonId={id} section={s} items={items} answers={answers} words={lesson.vocabulary} examples={open.includes("paragraph")} preview={sample} {...view(s)} />
          </div>
        ))}
        {quiz("practice", "Câu hỏi của giáo viên", "Questions from your teacher")}
      </>
    );
  else {
    const attempts = must(await supabase.from("lesson_attempts").select("*").eq("lesson_id", id).match(typeof query.attempt === "string" && sample ? { id: query.attempt } : { student_id: user.id }).order("started_at", { ascending: false })) as AttemptRow[];
    const running = attempts.find((a) => !a.submitted_at);
    const viewed = attempts.find((a) => a.id === query.attempt && a.submitted_at);
    const current = viewed ?? (student ? running : undefined);
    const ids = current?.item_ids ?? [];
    const asked = ids.length ? (must(await supabase.from("lesson_items").select(ITEM_COLUMNS).in("id", ids)) as Item[]) : [];
    const node = (i: Item) => {
      const found = exerciseOf(i, shown);
      return (
        <>
          {found ? <><MaterialView blocks={found.exercise.blocks} {...view(found.section)} />{i.part && <p className="mt-3 font-bold">{t(`Trả lời câu ${i.part})`, `Answer part ${i.part})`)}</p>}</> : <div className="whitespace-pre-line"><MathText lang="en" text={i.prompt_en} /></div>}
          {i.prompt_vi && <div className="tr mt-2 text-navy-soft"><MathText lang="vi" text={i.prompt_vi} /></div>}
        </>
      );
    };
    const questions = ids.flatMap((x) => { const item = asked.find((i) => i.id === x); return item ? [{ item, node: node(item) }] : []; });
    const past = attempts.filter((a) => a.submitted_at);
    const objective = items.filter((i) => i.type !== "open").length;
    body = viewed ? <TestResult attempt={viewed} questions={questions} lessonId={id} />
      : current ? <LessonTest key={current.id} attemptId={current.id} lessonId={id} questions={questions} />
      : (
        <>
          <div className="card mb-9">
            <p className="mb-4 max-w-prose">{t(`Bài kiểm tra gồm ${Math.min(10, objective)} câu lấy ngẫu nhiên từ các phần của bài. Không giới hạn thời gian; em được làm lại nhiều lần, mỗi lần một bộ câu mới.`, `The test has ${Math.min(10, objective)} questions drawn at random from every part of the lesson. There is no time limit, and each new try draws a new set.`)}</p>
            {student ? <ActionForm action={async () => { "use server"; return startLessonTest(id); }} submit={past.length ? t("Làm lại bài kiểm tra", "Take the test again") : t("Bắt đầu kiểm tra", "Start the test")} buttonClass="btn btn-gold" /> : <p className="text-navy-soft">{t("Chỉ học sinh làm được bài kiểm tra.", "Only students can take the test.")}</p>}
          </div>
          {past.length > 0 && (
            <Section title={t("Các lần đã làm", "Earlier attempts")}>
              <ul className="divide-y divide-line rounded-xl border border-line bg-white">
                {past.map((a) => <li key={a.id}><Link className="flex justify-between gap-3 px-5 py-3 hover:bg-mist" href={`/lessons/${id}?step=test&attempt=${a.id}`}><span>{fmtDate(a.submitted_at, lang)}</span><strong>{outOfTen(a.score!, a.max_score)}/10</strong></Link></li>)}
              </ul>
            </Section>
          )}
        </>
      );
  }

  const earned = step === "test" || (step === "practice" && items.some((i) => i.step === "practice"));
  const labels = [...new Set(shown.map((s) => s.source_label))];
  return (
    <Page
      title={lesson.title_en}
      intro={viTitle(lesson)}
      action={sample && <span className="flex flex-wrap gap-2">{lesson.published && <Link className="btn btn-gold" href={`/teacher/assign?lesson=${id}`}>{t("Giao cho lớp", "Set for a class")}</Link>}{editable && <><Link className="btn btn-line" href={`/teacher/lessons/${id}/activities`}>{t("Hoạt động học tập", "Activities")}</Link><Link className="btn btn-line" href={`/teacher/lessons/${id}`}>{t("Sửa bài học", "Edit lesson")}</Link></>}</span>}
    >
      {!lesson.published && <p className="mb-4"><Badge tone="gold">{t("Bản nháp, học sinh chưa thấy", "Draft, hidden from students")}</Badge></p>}
      {sample && <p className="mb-4 text-navy-soft">{t("Học sinh sẽ thấy như dưới đây. Ở chế độ xem trước, câu trả lời không được ghi nhận.", "This is what students see. In this preview, answers are not recorded.")}</p>}
      <nav aria-label={t("Các bước của bài học", "Lesson steps")} className="mb-6">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STEPS.map((s, i) => {
            const here = s === step;
            const closed = !open.includes(s);
            return (
              <li key={s}>
                <Link
                  href={`/lessons/${id}?step=${s}`} aria-current={here ? "step" : undefined}
                  className={`flex h-full flex-col rounded-lg border px-3 py-2 text-sm ${here ? "border-navy bg-navy text-white" : closed ? "border-dashed border-line text-navy-soft" : "border-line bg-white hover:border-navy"}`}
                >
                  <span className="font-bold">{i + 1}. {t(...STEP_LABEL[s])}</span>
                  <span className={here ? "text-white/80" : "text-navy-soft"}>{done.includes(s) ? t("Đã xong", "Done") : closed ? t("Chưa có", "Not available") : lang === "vi" ? STEP_LABEL[s][1] : ""}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
      <ViSwitch initial={(await cookies()).get("tr")?.value !== "off"}>
        {body}
        {["objectives", "paragraph", "practice"].includes(step) && shown.some((s) => !vi[s.id]) && <p className="tr mt-3 text-sm text-navy-soft">{t("Phần này chưa có bản dịch tiếng Việt đầy đủ.", "This part does not have a full Vietnamese translation yet.")}</p>}
        {translations.some((x) => x.ai) && <p className="tr mt-3 text-sm text-navy-soft">{t("Bản dịch do AI soạn, giáo viên đã duyệt.", "Translation drafted by AI and approved by a teacher.")}</p>}
      </ViSwitch>
      {labels.length > 0 && <p className="mt-2 mb-6 text-sm text-navy-soft">{t("Nguồn", "Source")}: {labels.join("; ")}</p>}
      {student && open.includes(step) && (
        earned || done.includes(step) ? (
          next ? <Link className={`btn ${done.includes(step) ? "btn-gold" : "btn-line"}`} href={`/lessons/${id}?step=${next}`}>{t("Bước tiếp theo", "Next step")}: {t(...STEP_LABEL[next])}</Link> : <Link className="btn btn-line" href={`/lessons?grade=${lesson.topic.grade}&chapter=${lesson.topic.id}`}>{t("Về danh sách bài", "Back to the lessons")}</Link>
        ) : (
          <ActionForm
            action={async () => { "use server"; return finishStep(id, step, next); }}
            submit={next ? `${t("Xong, sang bước", "Done, go to")}: ${t(...STEP_LABEL[next])}` : t("Hoàn thành bài học", "Finish the lesson")}
            buttonClass="btn btn-gold"
          />
        )
      )}
    </Page>
  );
}
