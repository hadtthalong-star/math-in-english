import Link from "next/link";
import { notFound } from "next/navigation";
import { addPack, aiFillItems, aiReading, aiTranslate, approveItems, buildActivities, deleteItem, saveIpa, saveItem, saveTranslation } from "@/actions/activities";
import { ActionForm } from "@/components/action-form";
import { answerText } from "@/components/lesson/answer-text";
import { MathInline } from "@/components/math-text";
import { Badge, Empty, Field, Page, Section } from "@/components/ui";
import { must } from "@/lib/action";
import { aiReady } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { blank, paras, paraText, type Fixes } from "@/lib/import/text";
import type { Block, Kind } from "@/lib/import/types";
import type { SuggestionFields } from "@/lib/lesson/ai";
import { packFor } from "@/lib/lesson/packs";
import { withIpa } from "@/lib/lesson/load";
import { draftAnswer, ITEM_COLUMNS, STEP_LABEL, type Item, type Step } from "@/lib/lesson/steps";
import { KIND_LABEL } from "@/lib/materials";
import { db } from "@/lib/supabase/server";

export const maxDuration = 300;

type Key = { answer: string; explanation_en: string; explanation_vi: string; notes: string[]; suggestion: SuggestionFields | null };
type Full = Item & { key: Key | null };
const QUIZ: Step[] = ["words", "notation", "sentences", "paragraph", "practice"];
const TYPES: [string, string, string][] = [["mcq", "Trắc nghiệm", "Multiple choice"], ["truefalse", "Đúng/sai", "True or false"], ["numeric", "Điền số", "Number"], ["text", "Điền chữ", "Short text"], ["open", "Tự luận", "Open answer"]];

async function ItemForm({ lessonId, item }: { lessonId: string; item?: Full }) {
  const { t } = await getT();
  const k = item?.key;
  const s = k?.suggestion;
  const area = (name: string, label: string, value: string | undefined, lang: string, rows = 2, hint?: string) => (
    <Field label={label} hint={hint}><textarea className="field" name={name} lang={lang} rows={rows} maxLength={5000} defaultValue={value} /></Field>
  );
  return (
    <ActionForm
      key={JSON.stringify(s)}
      className="mt-4 space-y-4" reset={!item}
      action={async (data) => { "use server"; return saveItem(lessonId, item?.id ?? null, data); }}
      submit={t("Lưu và duyệt", "Save and approve")}
    >
      {s && <p className="rounded-lg bg-gold-soft p-3 font-semibold">{t("Các ô trống đã được điền bằng đề xuất của AI. Hãy đọc kỹ trước khi lưu.", "Empty boxes were filled with AI suggestions. Read them carefully before saving.")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Thuộc bước", "Step")}><select className="field" name="step" defaultValue={item?.step ?? "paragraph"}>{QUIZ.map((x) => <option key={x} value={x}>{t(...STEP_LABEL[x])}</option>)}</select></Field>
        <Field label={t("Loại câu hỏi", "Question type")}><select className="field" name="type" defaultValue={item?.type ?? "mcq"}>{TYPES.map(([v, a, b]) => <option key={v} value={v}>{t(a, b)}</option>)}</select></Field>
        {area("prompt_en", t("Câu hỏi tiếng Anh", "Question in English"), item?.prompt_en, "en", 3, item?.exercise ? t("Ở phần Luyện tập, học sinh thấy bài gốc trong tài liệu thay cho ô này.", "In Practice, students see the original exercise instead of this text.") : undefined)}
        {area("prompt_vi", t("Bản dịch câu hỏi", "Vietnamese translation"), item?.prompt_vi || s?.prompt_vi, "vi", 3)}
        {area("options", t("Phương án, mỗi dòng một phương án", "Options, one per line"), item?.options.join("\n"), "en", 4, t("Chỉ dùng cho trắc nghiệm.", "Multiple choice only."))}
        {area("notes", t("Vì sao phương án sai, theo từng dòng", "Why each option is wrong, line by line"), k?.notes.map((n) => n || "-").join("\n"), "en", 4, t("Dòng của phương án đúng ghi dấu -.", "Put - on the line of the right option."))}
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        {area("answer", t("Đáp án", "Answer"), (item?.type === "mcq" && k?.answer ? String(Number(k.answer) + 1) : k?.answer) || s?.answer, "en", 2, t("Trắc nghiệm: số thứ tự phương án (1, 2, …). Đúng/sai: true hoặc false. Điền chữ: các cách viết được chấp nhận, ngăn bằng |.", "Multiple choice: the option number (1, 2, …). True or false: true or false. Short text: accepted wordings separated by |."))}
        <Field label={t("Đơn vị (nếu có)", "Unit (optional)")}><input className="field" name="unit" lang="en" maxLength={40} defaultValue={item?.unit} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {area("hint_en", t("Gợi ý tiếng Anh", "Hint in English"), item?.hint_en || s?.hint_en, "en")}
        {area("hint_vi", t("Gợi ý tiếng Việt", "Hint in Vietnamese"), item?.hint_vi || s?.hint_vi, "vi")}
        {area("explanation_en", t("Giải thích tiếng Anh", "Explanation in English"), k?.explanation_en || s?.explanation_en, "en", 3)}
        {area("explanation_vi", t("Giải thích tiếng Việt", "Explanation in Vietnamese"), k?.explanation_vi || s?.explanation_vi, "vi", 3)}
      </div>
    </ActionForm>
  );
}

export default async function Activities({ params, searchParams }: PageProps<"/teacher/lessons/[id]/activities">) {
  const user = await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  const { translate } = await searchParams;
  const supabase = await db();
  const { data: lesson } = await supabase.from("lessons").select("id, title_en, created_by, vocabulary(*)").eq("id", id).order("position", { referencedTable: "vocabulary" }).maybeSingle();
  if (!lesson || (lesson.created_by !== user.id && user.role !== "admin")) notFound();
  const items = must(await supabase.from("lesson_items").select(`${ITEM_COLUMNS}, key:lesson_item_keys(answer, explanation_en, explanation_vi, notes, suggestion)`).eq("lesson_id", id).order("position")) as unknown as Full[];
  const sections = must(await supabase.from("material_sections").select("id, kind, blocks, fixes, lesson_no, source:material_sources(sha256), translation:section_translations(lines, ai, approved)").eq("lesson_id", id).eq("published", true).neq("kind", "vocabulary").order("position")) as unknown as { id: string; kind: Kind; lesson_no: number; source: { sha256: string }; blocks: Block[]; fixes: Fixes; translation: { lines: Record<string, string>; ai: boolean; approved: boolean } | null }[];
  const words = await withIpa(supabase, lesson.vocabulary);
  const pack = sections[0] && packFor(sections[0].source.sha256, sections[0].lesson_no);
  const ai = aiReady();
  const chosen = sections.find((s) => s.id === translate);
  const none = t("Chưa có", "None");
  return (
    <Page
      title={t("Hoạt động học tập", "Activities")} intro={lesson.title_en}
      action={<Link className="btn btn-line" href={`/lessons/${id}`}>{t("Xem như học sinh", "View as a student")}</Link>}
    >
      <Section title={t("Tạo từ học liệu gốc", "Build from the original material")}>
        <div className="card">
          <p className="mb-4 max-w-prose">{t("Hệ thống lấy câu hỏi, đáp án từ các mục đã duyệt và xuất bản của bài này. Kết quả là bản nháp; học sinh chỉ thấy câu thầy cô đã duyệt. Bấm lại để cập nhật bản nháp; câu đã duyệt được giữ nguyên.", "Questions and answers come from this lesson's approved, published sections. The result is a draft: students only see what you approve. Building again refreshes drafts and leaves approved questions alone.")}</p>
          <ActionForm action={async () => { "use server"; return buildActivities(id); }} submit={t("Tạo hoạt động", "Build activities")} buttonClass="btn btn-gold" />
        </div>
      </Section>
      {pack && (
        <Section title={t("Phần bổ sung đã soạn sẵn cho bài này", "Additions prepared for this lesson")}>
          <div className="card">
            <p className="mb-4 max-w-prose">{t(`Gồm ${pack.items.length} câu hỏi thêm, gợi ý và lời giải hai thứ tiếng cho ${Object.keys(pack.fill).length} câu của phiếu gốc, bản dịch các phần học liệu. Nội dung do AI soạn trước và lưu thành bản nháp; học sinh chỉ thấy phần thầy cô đã duyệt.`, `It has ${pack.items.length} more questions, hints and solutions in two languages for ${Object.keys(pack.fill).length} original questions, and translations. It was drafted by AI and is saved as drafts; students see only what you approve.`)}</p>
            <p className="font-semibold">{t("Điều cần xem lại trong bản gốc", "To check in the original")}</p>
            <ul className="mt-1 mb-4 list-disc space-y-1 pl-6">{pack.notes.map((n) => <li key={n[1]}>{t(...n)}</li>)}</ul>
            <ActionForm action={async () => { "use server"; return addPack(id); }} submit={t("Thêm vào bản nháp", "Add as drafts")} buttonClass="btn btn-line" />
          </div>
        </Section>
      )}
      <Section title={t("AI bổ sung phần còn thiếu", "Let AI fill the gaps")}>
        <div className="card">
          {ai ? (
            <>
              <p className="mb-4 max-w-prose">{t("AI chỉ đề xuất gợi ý, giải thích, bản dịch và đáp án còn thiếu, cùng câu hỏi đọc hiểu. Không có gì đến học sinh trước khi thầy cô lưu.", "AI only drafts missing hints, explanations, translations and answers, plus reading questions. Nothing reaches students before you save it.")}</p>
              <div className="flex flex-wrap gap-4">
                <ActionForm action={async () => { "use server"; return aiFillItems(id); }} submit={t("Đề xuất cho câu còn thiếu", "Draft missing parts")} buttonClass="btn btn-line" />
                <ActionForm action={async () => { "use server"; return aiReading(id); }} submit={t("Soạn câu hỏi đọc hiểu", "Draft reading questions")} buttonClass="btn btn-line" />
              </div>
            </>
          ) : <p>{t("AI chưa bật vì máy chủ chưa có ANTHROPIC_API_KEY. Mọi phần khác vẫn dùng bình thường.", "AI is off because the server has no ANTHROPIC_API_KEY. Everything else works without it.")}</p>}
        </div>
      </Section>
      {QUIZ.map((step) => {
        const own = items.filter((i) => i.step === step);
        const drafts = own.filter((i) => !i.approved).map((i) => i.id);
        return (
          <Section
            key={step} title={`${t(...STEP_LABEL[step])} (${own.length - drafts.length}/${own.length} ${t("đã duyệt", "approved")})`}
            action={drafts.length > 0 && <ActionForm className="" action={async () => { "use server"; return approveItems(id, drafts, true); }} submit={t(`Duyệt cả ${drafts.length} câu nháp`, `Approve all ${drafts.length} drafts`)} buttonClass="btn btn-sm" confirm={t("Thầy cô đã đọc hết các câu nháp ở mục này?", "Have you read every draft in this part?")} />}
          >
            {own.length ? (
              <ul className="space-y-3">
                {own.map((i) => (
                  <li key={i.id} className="card py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div lang="en" className="min-w-0 flex-1 whitespace-pre-line wrap-anywhere">
                        {i.exercise !== null && <strong>Exercise {i.exercise}{i.part && ` ${i.part})`}. </strong>}<MathInline text={i.prompt_en} />
                        <p className="mt-1 text-navy-soft"><strong>{t("Đáp án", "Answer")}:</strong> {i.key?.answer ? <MathInline text={answerText(i, i.key.answer)} /> : t("tài liệu không có", "not in the source")}</p>
                        {draftAnswer(i.key) && <p className="mt-2 rounded-lg bg-gold-soft p-3"><strong>{t("Đáp án nháp do AI soạn", "Answer drafted by AI")}:</strong> <MathInline text={draftAnswer(i.key)!} /></p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge>{t(...(TYPES.find((x) => x[0] === i.type)!.slice(1) as [string, string]))}</Badge>
                        {i.ai && <Badge tone="gold">AI</Badge>}
                        {i.key?.suggestion && <Badge tone="gold">{t("Có đề xuất AI", "AI suggestion")}</Badge>}
                        <Badge tone={i.approved ? "right" : "plain"}>{i.approved ? t("Đã duyệt", "Approved") : t("Nháp", "Draft")}</Badge>
                        <ActionForm className="" action={async () => { "use server"; return approveItems(id, [i.id], !i.approved); }} submit={i.approved ? t("Về nháp", "Back to draft") : draftAnswer(i.key) ? t("Duyệt kèm đáp án nháp", "Approve with this answer") : t("Duyệt", "Approve")} buttonClass="btn btn-line btn-sm" />
                      </div>
                    </div>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm font-semibold text-navy-soft">{t("Sửa", "Edit")}</summary>
                      <ItemForm lessonId={id} item={i} />
                      <ActionForm className="mt-4" action={async () => { "use server"; return deleteItem(id, i.id); }} submit={t("Xóa câu này", "Delete this question")} buttonClass="btn btn-danger btn-sm" confirm={t("Xóa câu này cùng các câu trả lời của học sinh? Không thể hoàn tác.", "Delete this question and the answers students gave? This cannot be undone.")} />
                    </details>
                  </li>
                ))}
              </ul>
            ) : <Empty>{none}</Empty>}
          </Section>
        );
      })}
      <Section title={t("Thêm câu hỏi của thầy cô", "Add your own question")}><div className="card"><ItemForm lessonId={id} /></div></Section>
      {words.length > 0 && (
        <Section title={t("Phiên âm IPA", "IPA pronunciation")}>
          <div className="card">
            <p className="mb-4 max-w-prose">{t("Phiên âm Anh-Anh lấy từ từ điển có sẵn; ô trống là từ chưa có. Chỗ thầy cô sửa áp dụng cho toàn trường.", "British pronunciations come from a built-in dictionary; an empty box means the term is not in it. Your corrections apply to the whole school.")}</p>
            <ActionForm key={words.map((w) => w.ipa).join()} action={async (data) => { "use server"; return saveIpa(id, data); }} submit={t("Lưu phiên âm", "Save pronunciations")}>
              <div className="grid gap-3 sm:grid-cols-2">
                {words.map((w) => (
                  <label key={w.id} className="block">
                    <span lang="en" className="label"><MathInline text={w.term_en} /></span>
                    <input type="hidden" name="term" value={w.term_en} /><input type="hidden" name="before" value={w.ipa} />
                    <input className="field" name="ipa" maxLength={200} defaultValue={w.ipa} />
                  </label>
                ))}
              </div>
            </ActionForm>
          </div>
        </Section>
      )}
      {sections.length > 0 && (
        <Section title={t("Bản dịch học liệu", "Translations")}>
          <ul className="mb-4 flex flex-wrap gap-2">
            {sections.map((s) => <li key={s.id}><Link scroll={false} className={`btn btn-sm ${s === chosen ? "" : "btn-line"}`} href={`/teacher/lessons/${id}/activities?translate=${s.id}#translate`}>{t(...KIND_LABEL[s.kind])}: {!s.translation ? none : s.translation.approved ? t("đã duyệt", "approved") : t("nháp", "draft")}</Link></li>)}
          </ul>
          {chosen && (
            <div id="translate" className="card scroll-mt-24 space-y-5">
              {ai && <ActionForm className="" action={async () => { "use server"; return aiTranslate(id, chosen.id); }} submit={t("AI dịch nháp các dòng còn trống", "Draft empty lines with AI")} buttonClass="btn btn-line btn-sm" />}
              <ActionForm key={chosen.id + JSON.stringify(chosen.translation)} action={async (data) => { "use server"; return saveTranslation(id, chosen.id, data); }} submit={t("Lưu bản dịch", "Save translation")}>
                {paras(chosen.blocks).filter((p) => !blank(p)).map((p) => (
                  <label key={p.at} className="grid gap-2 border-b border-line pb-3 sm:grid-cols-2">
                    <span lang="en" className="whitespace-pre-line wrap-anywhere"><MathInline text={paraText(p, chosen.fixes)} /></span>
                    <input type="hidden" name="at" value={p.at} />
                    <textarea className="field" name="vi" lang="vi" rows={2} maxLength={5000} defaultValue={chosen.translation?.lines[p.at]} />
                  </label>
                ))}
              </ActionForm>
            </div>
          )}
        </Section>
      )}
    </Page>
  );
}
