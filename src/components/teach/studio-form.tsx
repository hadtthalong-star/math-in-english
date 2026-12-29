"use client";

import { useState, useSyncExternalStore } from "react";
import { createSheet } from "@/actions/studio";
import { ENGLISH, LEVELS, MATHS, MODES, SHEETS, TYPES, type Level, type Spec } from "@/lib/teach/studio";
import { ActionForm } from "../action-form";
import { useT } from "../lang";
import { Badge, Field } from "../ui";
import { shrink, store } from "./upload";

export type Exercise = { key: string; label: string; level: Level; answered: boolean; vi: boolean; view: React.ReactNode };
type Props = { grade: number; lesson: string; goals: string[]; exercises: Exercise[]; noKey: boolean; ready: boolean; ai: boolean };

export function StudioForm({ grade, lesson, goals, exercises, noKey, ready, ai }: Props) {
  const { t } = useT();
  const live = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [mode, setMode] = useState<Spec["mode"]>("source");
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState(8);
  const [levels, setLevels] = useState<Level[]>(["word", "sentence", "paragraph"]);
  const [file, setFile] = useState<File | null>(null);
  /** Path of the file once it is stored, so that a second try does not upload it again. */
  const [sent, setSent] = useState("");
  const pair = (x: readonly string[]) => t(x[0], x[1]);
  const typeName: Record<(typeof TYPES)[number], string> = { numeric: t("Điền số", "Number"), mcq: t("Trắc nghiệm", "Multiple choice"), truefalse: t("Đúng / Sai", "True or false"), text: t("Điền từ", "Words"), open: t("Tự luận", "Open answer") };
  const select = (name: string, label: string, options: Record<string, readonly string[]>, value: string) => <Field label={label}><select className="field" name={name} defaultValue={value}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{pair(v)}</option>)}</select></Field>;
  const shown = exercises.filter((e) => levels.includes(e.level));
  const quick = () => setPicked(shown.slice(0, count).map((e) => e.key));
  const blocked = mode !== "source" && !ai ? t("AI chưa bật trên máy chủ nên chế độ này chưa dùng được. Chế độ “Chọn bài từ phiếu gốc” không cần AI.", "AI is not set up on the server, so this mode cannot be used yet. Picking from the original needs no AI.")
    : mode === "convert" ? "" : !lesson ? t("Hãy chọn lớp, chương và bài ở bước 1.", "Choose a grade, chapter and lesson in step 1.")
    : !ready ? t("Bài này chưa có học liệu nào được duyệt. Hãy duyệt trong mục Học liệu trước.", "Nothing of this lesson is approved yet. Review it under Materials first.")
    : mode === "source" && !exercises.length ? t("Phiếu bài tập của bài này chưa được duyệt.", "The worksheet of this lesson is not approved yet.") : "";

  const send = async (data: FormData) => {
    data.delete("upload");
    if (mode === "convert" && file) {
      let path = sent;
      if (!path) {
        const ext = (file.name.toLowerCase().match(/\.(pdf|docx|png|jpe?g|webp|gif)$/)?.[1] ?? "").replace("jpeg", "jpg");
        if (!ext) return { error: t("Hãy chọn tệp DOCX, PDF hoặc ảnh PNG, JPG.", "Choose a DOCX, PDF, PNG or JPG file.") };
        if (file.size > 20 * 1024 * 1024) return { error: t("Tệp lớn hơn 20 MB.", "The file is over 20 MB.") };
        try {
          if (ext === "pdf" || ext === "docx") path = await store(file, ext);
          else { const p = await shrink(file, 2200); path = await store(p.blob, p.ext); }
        } catch { return { error: t("Chưa tải tệp lên được. Hãy thử lại.", "The upload failed. Try again.") }; }
        setSent(path);
      }
      data.set("file", path);
      data.set("file_name", file.name);
      data.delete("text");
    }
    return createSheet(data);
  };
  return (
    <ActionForm action={send} className="space-y-8" buttonClass="btn btn-gold" submit={mode === "source" ? t(`Tạo phiếu từ ${picked.length} bài đã chọn`, `Create a sheet from ${picked.length} exercises`) : mode === "similar" ? t("AI tạo phiếu", "Create with AI") : t("Chuyển sang tiếng Anh", "Convert to English")}>
      <input type="hidden" name="grade" value={grade} /><input type="hidden" name="lesson" value={lesson} />
      <fieldset>
        <legend className="mb-3 text-lg font-bold">{t("2. Cách tạo phiếu", "2. How to make it")}</legend>
        <div className="grid gap-3 md:grid-cols-3">
          {(Object.keys(MODES) as Spec["mode"][]).map((m) => (
            <label key={m} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 has-checked:border-navy has-checked:bg-gold-soft">
              <input type="radio" name="mode" value={m} className="mt-1 size-4 accent-navy" checked={mode === m} onChange={() => setMode(m)} />
              <span><strong className="block">{pair(MODES[m])}</strong><span className="text-sm text-navy-soft">{{ source: t("Nguyên văn bài tập và đáp án của tài liệu. Không gọi AI.", "Exercises and answers exactly as in the material. No AI."), similar: t("Cùng dạng với bài gốc, khác số liệu hoặc bối cảnh.", "Same form as the original, with other numbers or contexts."), convert: t("Từ tệp Word, PDF, ảnh hoặc đoạn văn bản dán vào.", "From a Word file, PDF, photo or pasted text.") }[m]}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-lg font-bold">{t("3. Yêu cầu của phiếu", "3. What it should be like")}</legend>
        <div className="card space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {select("sheet", t("Loại phiếu", "Kind of sheet"), SHEETS, "classwork")}
            <Field label={t("Ngôn ngữ", "Language")}><select className="field" name="lang" defaultValue="en"><option value="en">{t("Tiếng Anh", "English")}</option><option value="bilingual">{t("Song ngữ Anh – Việt", "English and Vietnamese")}</option></select></Field>
            {mode === "similar" ? select("maths", t("Độ khó Toán", "Difficulty of the maths"), MATHS, "mixed") : <input type="hidden" name="maths" value="mixed" />}
            {mode === "source" ? <input type="hidden" name="english" value="medium" /> : select("english", t("Độ khó tiếng Anh", "Difficulty of the English"), ENGLISH, "medium")}
          </div>
          {mode !== "convert" && (
            <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
              <Field label={t("Số câu", "Questions")}><input className="field" type="number" name="count" min={1} max={30} required value={count || ""} onChange={(e) => setCount(Number(e.target.value))} /></Field>
              <fieldset><legend className="label">{t("Mức ngôn ngữ", "Language level")}</legend><div className="flex flex-wrap gap-x-6">{(Object.keys(LEVELS) as Level[]).map((l) => <label key={l} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-navy" name="levels" value={l} checked={levels.includes(l)} onChange={(e) => setLevels((x) => (e.target.checked ? [...x, l] : x.filter((y) => y !== l)))} />{pair(LEVELS[l])}</label>)}</div></fieldset>
            </div>
          )}
          {mode === "convert" && <><input type="hidden" name="count" value={1} /><input type="hidden" name="levels" value="sentence" /></>}
          {mode === "similar" ? (
            <fieldset><legend className="label">{t("Loại câu hỏi", "Question types")}</legend><div className="flex flex-wrap gap-x-6">{TYPES.map((v) => <label key={v} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-navy" name="types" value={v} defaultChecked={v !== "text"} />{typeName[v]}</label>)}</div></fieldset>
          ) : <input type="hidden" name="types" value="open" />}
          {mode === "similar" && (
            <fieldset className="space-y-2">
              <legend className="label">{t("Mục tiêu", "Objectives")}</legend>
              {goals.map((g) => <label key={g} className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-navy" name="goals" value={g} /><span lang="en">{g}</span></label>)}
              <input className="field" name="goal_more" maxLength={500} aria-label={t("Mục tiêu khác", "Another objective")} placeholder={t("Mục tiêu khác, nếu có", "Another objective, if any")} />
            </fieldset>
          )}
          {mode === "source" && <p className="text-sm text-navy-soft">{t("Tài liệu gốc không ghi độ khó, nên thầy cô chọn trực tiếp từng bài. Mức Word, Sentence, Paragraph được ước lượng theo lượng chữ trong đề.", "The original does not state a difficulty, so you pick each exercise yourself. The language level is estimated from the amount of text.")}</p>}
          {mode !== "source" && <Field label={t("Yêu cầu thêm", "Your request")}><textarea className="field" name="request" rows={2} maxLength={3000} /></Field>}
        </div>
      </fieldset>

      {mode === "convert" ? (
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{t("4. Phiếu tiếng Việt", "4. The Vietnamese worksheet")}</legend>
          <div className="card space-y-4">
            <Field label={t("Tệp DOCX, PDF hoặc ảnh (tối đa 20 MB, PDF tối đa 10 trang)", "DOCX, PDF or picture (up to 20 MB, PDF up to 10 pages)")}>
              <input type="file" name="upload" accept=".docx,.pdf,.png,.jpg,.jpeg,.webp,.gif" disabled={!live} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setSent(""); }} className="field text-sm file:mr-3 file:rounded-md file:border-0 file:bg-mist file:px-3 file:py-1.5 file:font-semibold file:text-navy" />
            </Field>
            {!file && <Field label={t("Hoặc dán nội dung", "Or paste the text")}><textarea lang="vi" className="field" name="text" rows={6} maxLength={30000} /></Field>}
            <p className="text-sm text-navy-soft">{t("Nội dung được gửi tới Claude (Anthropic) để chuyển ngữ. Không tải lên tệp có thông tin cá nhân của học sinh. Hình trong tệp Word được giữ lại; hình trong PDF và ảnh chụp cần thêm lại trong phần chỉnh sửa. Tệp được xóa sau khi chuyển xong.", "The content is sent to Claude (Anthropic). Do not upload files with students' personal information. Pictures in Word files are kept; those in PDFs and photos have to be added again in the editor. The file is deleted once it is converted.")}{lesson ? "" : ` ${t("Chọn bài ở bước 1 nếu muốn dùng đúng thuật ngữ của bài.", "Choose a lesson in step 1 to use its vocabulary.")}`}</p>
          </div>
        </fieldset>
      ) : exercises.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-lg font-bold">{mode === "source" ? t("4. Chọn bài tập", "4. Pick exercises") : t("4. Bài làm mẫu cho AI (không bắt buộc)", "4. Models for AI (optional)")}</legend>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-line btn-sm" onClick={quick}>{t(`Chọn nhanh ${Math.min(count, shown.length)} bài đầu`, `Pick the first ${Math.min(count, shown.length)}`)}</button>
            <button type="button" className="btn btn-line btn-sm" disabled={!picked.length} onClick={() => setPicked([])}>{t("Bỏ chọn", "Clear")}</button>
            <span role="status" className="text-sm">{t(`Đã chọn ${picked.length}/${exercises.length}`, `${picked.length} of ${exercises.length} picked`)}</span>
          </div>
          {noKey && <p className="mb-3 text-sm text-navy-soft">{t("Đáp án của bài này chưa có hoặc chưa được duyệt, nên một số câu sẽ để trống đáp án.", "The answers of this lesson are missing or not approved, so some questions will come without an answer.")}</p>}
          <ul className="max-h-[36rem] space-y-3 overflow-y-auto pr-1">
            {exercises.map((e) => (
              <li key={e.key} hidden={!levels.includes(e.level) && !picked.includes(e.key)}>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-4 has-checked:border-navy has-checked:bg-gold-soft">
                  <input type="checkbox" name="pick" value={e.key} className="mt-1 size-5 shrink-0 accent-navy" checked={picked.includes(e.key)} onChange={(x) => setPicked((l) => (x.target.checked ? [...l, e.key] : l.filter((k) => k !== e.key)))} />
                  <span className="min-w-0 flex-1"><span className="mb-1 flex flex-wrap items-center gap-2"><strong>{e.label}</strong><Badge>{e.level[0].toUpperCase() + e.level.slice(1)}</Badge>{e.answered ? <Badge tone="right">{t("Có đáp án", "Has an answer")}</Badge> : <Badge tone="gold">{t("Chưa có đáp án", "No answer")}</Badge>}{e.vi && <Badge>{t("Có bản dịch", "Has Vietnamese")}</Badge>}</span>{e.view}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      {mode !== "source" && <label className="flex items-center gap-3"><input type="checkbox" name="again" className="size-5 accent-navy" />{t("Tạo bản khác dù đã có phiếu từ đúng yêu cầu này", "Make another version even if this request was answered before")}</label>}
      {blocked && <p className="rounded-xl border border-gold bg-gold-soft px-5 py-4">{blocked}</p>}
    </ActionForm>
  );
}
