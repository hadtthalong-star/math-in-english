"use client";

import { useState } from "react";
import { SKILL, SKILLS, typeName } from "@/lib/tests";
import type { Criterion, QuestionType, Skill, Vocab } from "@/lib/types";
import { useT } from "./lang";
import { MathInline, MathText } from "./math-text";

/** Textarea with a live preview of $math$, **bold**, ## headings and - lists. */
export function MathArea({ name, label, defaultValue = "", required, lang, rows = 4 }: { name: string; label: string; defaultValue?: string; required?: boolean; lang?: string; rows?: number }) {
  const { t } = useT();
  const [text, setText] = useState(defaultValue);
  return (
    <div className="min-w-0">
      <label className="block">
        <span className="label">{label}</span>
        <textarea className="field font-mono text-sm" name={name} rows={rows} lang={lang} required={required} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {text.trim() && (
        <div className="mt-2 rounded-lg bg-mist p-4">
          <p className="mb-2 text-xs font-semibold text-navy-soft">{t("Xem trước", "Preview")}</p>
          <MathText text={text} lang={lang} />
        </div>
      )}
    </div>
  );
}

// Rows carry a client-only key so React keeps inputs with their row when one is removed.
type Keyed<R> = R & { key: number };
let nextKey = 0;
const keyed = <R,>(row: R): Keyed<R> => ({ ...row, key: nextKey++ });
function useRows<R extends object>(initial: R[]) {
  const [rows, setRows] = useState<Keyed<R>[]>(() => initial.map(keyed));
  return {
    rows,
    add: (row: R) => setRows((r) => [...r, keyed(row)]),
    remove: (key: number) => setRows((r) => r.filter((x) => x.key !== key)),
    edit: (key: number, patch: Partial<R>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x))),
    json: () => JSON.stringify(rows.map((r) => ({ ...r, key: undefined }))),
  };
}

const Remove = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" className="btn btn-danger btn-sm self-end" onClick={onClick}>{label}</button>
);

export function VocabEditor({ initial }: { initial: Vocab[] }) {
  const { t } = useT();
  const { rows, add, remove, edit, json } = useRows<Vocab>(initial);
  const cols: [keyof Vocab, string, boolean][] = [
    ["term_en", t("Thuật ngữ tiếng Anh", "English term"), true],
    ["ipa", t("Phiên âm IPA", "IPA"), false],
    ["meaning_vi", t("Nghĩa tiếng Việt", "Vietnamese meaning"), true],
    ["example_en", t("Câu ví dụ", "Example sentence"), false],
  ];
  return (
    <fieldset className="space-y-3">
      <legend className="label">{t("Từ vựng", "Vocabulary")}</legend>
      <input type="hidden" name="vocab" value={json()} />
      {rows.map((r) => (
        <div key={r.key} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1.5fr_auto]">
          {cols.map(([k, label, required]) => (
            <label key={k} className="block text-sm">
              <span className="mb-1 block text-navy-soft">{label}</span>
              <input className="field py-2" required={required} value={r[k]} onChange={(e) => edit(r.key, { [k]: e.target.value })} />
            </label>
          ))}
          <Remove onClick={() => remove(r.key)} label={t("Xóa", "Remove")} />
        </div>
      ))}
      <button type="button" className="btn btn-line btn-sm" onClick={() => add({ term_en: "", ipa: "", meaning_vi: "", example_en: "" })}>{t("Thêm từ", "Add a word")}</button>
    </fieldset>
  );
}

export function RubricEditor({ initial, locked }: { initial: Criterion[]; locked: boolean }) {
  const { t } = useT();
  const { rows, add, remove, edit, json } = useRows<Criterion>(initial);
  return (
    <fieldset className="space-y-3">
      <legend className="label">{t("Tiêu chí chấm", "Rubric")}: {t(`tổng ${rows.reduce((s, r) => s + (r.max || 0), 0)} điểm`, `${rows.reduce((s, r) => s + (r.max || 0), 0)} points in total`)}</legend>
      <input type="hidden" name="rubric" value={json()} />
      {locked && <p className="text-sm text-navy-soft">{t("Đã có bài được chấm nên tiêu chí được giữ nguyên.", "Work has been graded, so the rubric is locked.")}</p>}
      {rows.map((r) => (
        <div key={r.key} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[1fr_1fr_6rem_auto]">
          <label className="block text-sm"><span className="mb-1 block text-navy-soft">{t("Tiếng Anh", "English")}</span><input className="field py-2" required readOnly={locked} value={r.en} onChange={(e) => edit(r.key, { en: e.target.value })} /></label>
          <label className="block text-sm"><span className="mb-1 block text-navy-soft">{t("Tiếng Việt", "Vietnamese")}</span><input className="field py-2" readOnly={locked} value={r.vi} onChange={(e) => edit(r.key, { vi: e.target.value })} /></label>
          <label className="block text-sm"><span className="mb-1 block text-navy-soft">{t("Điểm", "Points")}</span><input className="field py-2" type="number" min={0.5} max={100} step={0.5} required readOnly={locked} value={r.max || ""} onChange={(e) => edit(r.key, { max: Number(e.target.value) })} /></label>
          {!locked && rows.length > 1 && <Remove onClick={() => remove(r.key)} label={t("Xóa", "Remove")} />}
        </div>
      ))}
      {!locked && <button type="button" className="btn btn-line btn-sm" onClick={() => add({ en: "", vi: "", max: 2 })}>{t("Thêm tiêu chí", "Add a criterion")}</button>}
    </fieldset>
  );
}

/** Type, options and answer change together, so they share one editor. */
export function AnswerEditor({ type: t0, options, answer: a0, skill, unit }: { type: QuestionType; options: string[]; answer: string; skill: Skill; unit: string }) {
  const { t } = useT();
  const [type, setType] = useState(t0);
  const [answer, setAnswer] = useState(a0);
  const { rows, add, remove, edit } = useRows<{ text: string }>((options.length ? options : ["", "", "", ""]).map((text) => ({ text })));
  const removeOption = (index: number) => {
    remove(rows[index].key);
    const chosen = Number(answer);
    setAnswer(answer === "" || chosen === index ? "" : String(chosen > index ? chosen - 1 : chosen));
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
      <label className="block">
        <span className="label">{t("Loại câu hỏi", "Question type")}</span>
        <select className="field" name="type" value={type} onChange={(e) => { setType(e.target.value as QuestionType); setAnswer(""); }}>
          {(["mcq", "truefalse", "numeric", "text", "open"] as const).map((x) => <option key={x} value={x}>{typeName(x, t)}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="label">{t("Đánh giá kĩ năng", "Skill assessed")}</span>
        <select className="field" name="skill" defaultValue={skill}>{SKILLS.map((x) => <option key={x} value={x}>{t(...SKILL[x])}</option>)}</select>
      </label>
      </div>
      <input type="hidden" name="options" value={JSON.stringify(type === "mcq" ? rows.map((r) => r.text) : [])} />
      {type === "open" ? (
        <div>
          <label className="block"><span className="label">{t("Bài mẫu hoặc gợi ý chấm (không bắt buộc)", "Model answer or marking notes (optional)")}</span><textarea className="field" name="answer" lang="en" rows={5} maxLength={5000} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
          <p className="mt-1 text-sm text-navy-soft">{t("Giáo viên chấm câu này. Học sinh xem được bài mẫu khi được xem đáp án.", "A teacher marks this. Students see the model answer when answers are shared.")}</p>
        </div>
      ) : type === "numeric" || type === "text" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">{t("Đáp số", "Answer")}</span>
            <input className="field" name="answer" required maxLength={300} value={answer} onChange={(e) => setAnswer(e.target.value)} />
            <span className="mt-1 block text-sm text-navy-soft">{type === "numeric" ? t("Số nguyên, thập phân hoặc phân số. 3,5 = 3.5 = 7/2.", "Integer, decimal or fraction. 3.5 = 7/2.") : t("Ngăn các cách viết được chấp nhận bằng dấu |. Không phân biệt hoa thường, dấu câu.", "Separate accepted wordings with |. Case and punctuation do not matter.")}</span>
          </label>
          <label className="block"><span className="label">{t("Đơn vị (không bắt buộc)", "Unit (optional)")}</span><input className="field" name="unit" maxLength={40} defaultValue={unit} /></label>
        </div>
      ) : (
        <fieldset className="space-y-2">
          <legend className="label">{t("Chọn đáp án đúng", "Select the correct answer")}</legend>
          {type === "truefalse"
            ? ["true", "false"].map((v) => (
                <label key={v} className="flex min-h-10 items-center gap-3"><input type="radio" className="size-4 accent-navy" name="answer" value={v} required checked={answer === v} onChange={() => setAnswer(v)} />{v === "true" ? "True" : "False"}</label>
              ))
            : rows.map((r, i) => (
                <div key={r.key} className="flex flex-wrap items-center gap-3">
                  <input type="radio" className="size-4 accent-navy" name="answer" value={i} required checked={answer === String(i)} onChange={() => setAnswer(String(i))} aria-label={t(`Đáp án ${i + 1} là đúng`, `Option ${i + 1} is correct`)} />
                  <input className="field max-w-sm flex-1 py-2" required aria-label={t(`Đáp án ${i + 1}`, `Option ${i + 1}`)} value={r.text} onChange={(e) => edit(r.key, { text: e.target.value })} />
                  <span className="min-w-12"><MathInline text={r.text} /></span>
                  {rows.length > 2 && <button type="button" className="btn btn-danger btn-sm" onClick={() => removeOption(i)}>{t("Xóa", "Remove")}</button>}
                </div>
              ))}
          {type === "mcq" && rows.length < 6 && <button type="button" className="btn btn-line btn-sm" onClick={() => add({ text: "" })}>{t("Thêm đáp án", "Add an option")}</button>}
        </fieldset>
      )}
    </div>
  );
}
