"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import { fillGaps } from "@/actions/studio";
import { browserDb } from "@/lib/supabase/browser";
import type { Shape } from "@/lib/teach/figure";
import { IMAGE } from "@/lib/teach/plan";
import { answerFits, byAi, issues, type Issue } from "@/lib/teach/question";
import type { SheetQuestion } from "@/lib/teach/slides";
import { useT } from "../lang";
import { MathInline } from "../math-text";
import { Badge } from "../ui";
import { useUnsaved } from "./plan-editor";
import { Rich } from "./rich";
import { shrink, store, type Ext } from "./upload";

// Few worksheets need a drawing, so the drawing tool loads when it is opened.
const FigureMaker = dynamic(() => import("./figure-maker").then((m) => m.FigureMaker));

type Row = SheetQuestion & { id: number };
type Text = "prompt" | "prompt_vi" | "answer" | "explanation";
type Initial = { intro: string; questions: SheetQuestion[]; lang?: "en" | "bilingual"; drawings?: Record<string, Shape[]> };
const empty = (id: number): Row => ({ id, type: "numeric", prompt: "", options: [], unit: "", answer: "", explanation: "", origin: "teacher" });

const FORMULAS = ["\\frac{a}{b}", "x^{2}", "x_{1}", "\\sqrt{x}", "\\sqrt[3]{x}", "\\left|x\\right|", "\\times", "\\div", "\\pm", "\\ne", "\\le", "\\ge", "\\approx", "\\widehat{ABC}", "60^\\circ", "\\triangle ABC", "\\perp", "\\parallel", "\\sim", "\\cong", "\\overrightarrow{AB}", "\\in", "\\notin", "\\cup", "\\cap", "\\pi", "\\begin{cases}x+y=1\\\\x-y=3\\end{cases}"];

export function SheetEditor({ initial, urls: known, ai }: { initial: Initial; urls: Record<string, string>; ai: boolean }) {
  const { t } = useT();
  const [intro, setIntro] = useState(initial.intro);
  const [first] = useState<Row[]>(() => initial.questions.map((q, id) => ({ ...q, id })));
  const [rows, setRows] = useState(first);
  const [lang, setLang] = useState(initial.lang ?? "en");
  const [drawings, setDrawings] = useState(initial.drawings ?? {});
  const [urls, setUrls] = useState(known);
  const [making, setMaking] = useState<{ id: number; token?: string; shapes: Shape[] } | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);
  /** Where the cursor was last, so that a formula goes there. */
  const spot = useRef<{ id: number; field: Text; at: number; to: number } | null>(null);
  const both = lang === "bilingual";
  useUnsaved(rows !== first || intro !== initial.intro || lang !== (initial.lang ?? "en"));

  const TYPES: [SheetQuestion["type"], string][] = [["numeric", t("Điền số", "Number")], ["mcq", t("Trắc nghiệm", "Multiple choice")], ["truefalse", t("Đúng / Sai", "True or false")], ["text", t("Điền từ", "Words")], ["open", t("Tự luận (giáo viên đọc)", "Open answer (you read it)")]];
  const ISSUE: Record<Issue, string> = {
    no_answer: t("Chưa có đáp án.", "There is no answer yet."), bad_math: t("Có công thức chưa hiển thị được hoặc thiếu dấu $.", "A formula cannot be displayed or lacks a $ sign."), wrong_sum: t("Lời giải có phép tính có vẻ không đúng.", "A calculation in the solution does not seem to be right."),
    clash: t("Đáp án không thỏa mãn phương trình trong đề.", "The answer does not satisfy the equation in the question."), no_vi: t("Phiếu song ngữ nhưng câu này chưa có tiếng Việt.", "The sheet is bilingual, but this question has no Vietnamese."),
    numbers: t("Các số trong bản tiếng Anh và tiếng Việt không giống nhau.", "The numbers in the English and Vietnamese versions differ."), no_picture: t("Câu gốc có hình. Hãy thêm hình hoặc vẽ lại.", "The original has a picture. Add it or draw it."),
  };
  const ORIGIN = (q: Row) => ({
    source: <Badge tone="right">{t("Học liệu gốc", "Original material")}{q.label && `: ${q.label}`}</Badge>, ai: <Badge tone="gold">{t("AI tạo", "Written by AI")}{q.label && `, ${t("tương tự", "similar to")} ${q.label}`}</Badge>,
    translated: <Badge tone="gold">{t("AI chuyển từ bản tiếng Việt", "Converted from Vietnamese by AI")}</Badge>, teacher: <Badge>{t("Giáo viên viết", "Written by you")}</Badge>,
  })[q.origin ?? "teacher"];
  const FIELD = { answer: t("đáp án", "answer"), explanation: t("lời giải", "solution"), prompt_vi: t("tiếng Việt", "Vietnamese") } as Record<string, string>;

  // Any change to a question written by AI asks for a new look at it.
  const edit = (id: number, patch: Partial<Row>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, checked: false, ...patch } : r)));
  const move = (i: number, by: number) => setRows((l) => { const n = [...l]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n; });
  const track = (id: number, field: Text) => (e: React.SyntheticEvent<HTMLTextAreaElement | HTMLInputElement>) => { const x = e.currentTarget; spot.current = { id, field, at: x.selectionStart ?? x.value.length, to: x.selectionEnd ?? x.value.length }; };
  const insert = (row: Row, tex: string) => {
    const s = spot.current?.id === row.id ? spot.current : { id: row.id, field: "prompt" as Text, at: row.prompt.length, to: row.prompt.length };
    const value = row[s.field] ?? "";
    const open = (value.slice(0, s.at).replaceAll("\\$", "").split("$").length - 1) % 2;
    const add = open ? tex : `$${tex}$`;
    edit(row.id, { [s.field]: value.slice(0, s.at) + add + value.slice(s.to) });
    spot.current = { ...s, at: s.at + add.length, to: s.at + add.length };
  };
  const place = async (row: number, blob: Blob, ext: Ext, w: number, h: number, old?: string): Promise<string> => {
    const path = await store(blob, ext);
    const { data } = await (await browserDb()).storage.from("sheets").createSignedUrl(path, 3600);
    if (data) setUrls((u) => ({ ...u, [path.replace(/^.*\//, "")]: data.signedUrl }));
    const k = Math.min(1, 420 / w), token = `[[image:${path}|${Math.round(w * k)}|${Math.round(h * k)}|]]`;
    setRows((l) => l.map((r) => (r.id === row ? { ...r, checked: false, prompt: old && r.prompt.includes(old) ? r.prompt.replace(old, token) : `${r.prompt.trimEnd()}\n${token}`.trimStart() } : r)));
    return path;
  };
  const picture = async (row: number, file: File | null | undefined) => {
    if (!file) return;
    setNote({ text: t("Đang tải hình…", "Uploading the picture…") });
    try { const p = await shrink(file, 1600); await place(row, p.blob, p.ext, p.w, p.h); setNote({ text: "" }); }
    catch { setNote({ bad: true, text: t("Chưa thêm được hình. Hãy dùng tệp PNG hoặc JPG.", "The picture could not be added. Use a PNG or JPG file.") }); }
  };
  const gaps = rows.filter((q) => q.prompt.trim() && (!q.answer.trim() || (both && !q.prompt_vi?.trim())));
  const fill = async () => {
    setBusy(true); setNote({ text: t("AI đang soạn phần còn thiếu…", "AI is writing the missing parts…") });
    try {
      const { filled, error } = await fillGaps(gaps.map((q) => ({ key: `n${q.id}`, type: q.type, prompt: q.prompt, options: q.options, answer: q.answer, explanation: q.explanation })));
      if (!filled) return setNote({ bad: true, text: error ?? "" });
      let n = 0;
      const next = rows.map((q) => {
        const f = gaps.includes(q) ? filled[`n${q.id}`] : undefined;
        if (!f) return q;
        const patch: Partial<Row> = {};
        if (!q.answer.trim() && f.answer && answerFits({ ...q, explanation: "" }, f.answer)) patch.answer = f.answer;
        if (!q.explanation.trim() && f.explanation && (q.answer.trim() || patch.answer)) patch.explanation = f.explanation;
        if (both && !q.prompt_vi?.trim() && f.prompt_vi) patch.prompt_vi = f.prompt_vi;
        if (!Object.keys(patch).length) return q;
        n++;
        return { ...q, ...patch, checked: false, ai: [...new Set([...(q.ai ?? []), ...Object.keys(patch)])] };
      });
      setRows(next);
      setNote({ text: t(`AI đã bổ sung ${n} câu. Hãy đọc lại từng câu rồi lưu.`, `AI added to ${n} questions. Read each one, then save.`) });
    } catch { setNote({ bad: true, text: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") }); } finally { setBusy(false); }
  };
  const unread = rows.filter((q) => byAi(q) && !q.checked).length;

  return (
    <div className="space-y-5">
      <input type="hidden" name="content" value={JSON.stringify({ intro, lang, drawings: Object.fromEntries(Object.entries(drawings).filter(([p]) => rows.some((r) => r.prompt.includes(p)))), questions: rows.map((r) => ({ ...r, id: undefined })) })} />
      <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
        <label className="block"><span className="label">{t("Lời dặn đầu phiếu", "Instructions at the top")}</span><textarea lang="en" className="field" rows={2} maxLength={5000} value={intro} onChange={(e) => setIntro(e.target.value)} /></label>
        <label className="block"><span className="label">{t("Ngôn ngữ bản học sinh", "Language for students")}</span><select className="field" value={lang} onChange={(e) => setLang(e.target.value as "en" | "bilingual")}><option value="en">{t("Tiếng Anh", "English")}</option><option value="bilingual">{t("Song ngữ Anh – Việt", "English and Vietnamese")}</option></select></label>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-5 py-3">
        <p className="min-w-0 flex-1 basis-64 text-sm">{unread ? t(`${unread} câu có nội dung do AI viết cần đọc và đánh dấu trước khi duyệt.`, `${unread} questions with AI content have to be read and ticked before you can approve.`) : t("Không còn câu nào do AI viết chưa kiểm tra.", "No AI content is left unchecked.")}</p>
        {gaps.length > 0 && ai && <button type="button" className="btn btn-line btn-sm" disabled={busy} onClick={() => void fill()}>{busy ? t("Đang xử lý…", "Working…") : t(`AI bổ sung phần còn thiếu (${gaps.length} câu)`, `Let AI fill the gaps (${gaps.length})`)}</button>}
      </div>
      <p role="status" className={`text-sm font-semibold empty:hidden ${note.bad ? "text-wrong" : ""}`}>{note.text}</p>
      <ol className="space-y-5">
        {rows.map((q, i) => {
          const found = q.prompt.trim() ? issues(q, both) : [];
          const area = (field: Text, label: string, rowsShown: number, vi = false) => (
            <label className="block"><span className="label">{label}</span><textarea lang={vi ? "vi" : "en"} className="field font-mono text-sm" rows={rowsShown} maxLength={5000} value={q[field] ?? ""} onSelect={track(q.id, field)} onChange={(e) => { edit(q.id, { [field]: e.target.value }); track(q.id, field)(e); }}
              onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f && field === "prompt") { e.preventDefault(); void picture(q.id, f); } }} /></label>
          );
          const images = q.prompt.split("\n").flatMap((l) => { const m = l.trim().match(IMAGE); return m ? [m] : []; });
          return (
            <li key={q.id} className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold">{t("Câu", "Question")} {i + 1}</h3>
                  {ORIGIN(q)}{q.edited && <Badge>{t("Đã sửa", "Edited")}</Badge>}
                  {q.origin !== "ai" && q.ai?.length ? <Badge tone="gold">{t("AI viết", "By AI")}: {q.ai.map((a) => FIELD[a]).join(", ")}</Badge> : null}
                  {q.section && <Link className="link text-sm" href={`/teacher/view/${q.section}`} target="_blank">{t("Xem gốc", "See original")}</Link>}
                </div>
                <span className="flex gap-2">
                  <button type="button" className="btn btn-line btn-sm" disabled={!i} aria-label={t(`Chuyển câu ${i + 1} lên`, `Move question ${i + 1} up`)} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn btn-line btn-sm" disabled={i === rows.length - 1} aria-label={t(`Chuyển câu ${i + 1} xuống`, `Move question ${i + 1} down`)} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setRows((l) => l.filter((r) => r.id !== q.id))}>{t("Xóa câu", "Delete")}</button>
                </span>
              </div>
              {found.length > 0 && <ul className="list-disc rounded-lg bg-gold-soft py-2 pr-4 pl-8 text-sm">{found.map((x) => <li key={x}>{ISSUE[x]}</li>)}</ul>}
              <div className={both || q.prompt_vi ? "grid gap-3 lg:grid-cols-2" : ""}>
                {area("prompt", t("Đề bài (tiếng Anh)", "Question (English)"), 3)}
                {(both || q.prompt_vi) && area("prompt_vi", both ? t("Tiếng Việt", "Vietnamese") : t("Bản tiếng Việt (chỉ giáo viên thấy)", "Vietnamese (only you see it)"), 3, true)}
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <details className="min-w-0 basis-full rounded-lg border border-line px-4 py-2 open:pb-4">
                  <summary className="text-sm font-semibold">{t("Thêm công thức", "Insert a formula")}</summary>
                  <p className="my-2 text-sm text-navy-soft">{t("Công thức vào đúng chỗ con trỏ, viết bằng LaTeX giữa hai dấu $.", "It goes where the cursor is, as LaTeX between $ signs.")}</p>
                  <div className="flex flex-wrap gap-1.5">{FORMULAS.map((f) => <button key={f} type="button" className="btn btn-line btn-sm min-w-11" aria-label={`${t("Chèn", "Insert")} ${f}`} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(q, f)}><MathInline text={`$${f}$`} /></button>)}</div>
                </details>
                <button type="button" className="btn btn-line btn-sm" onClick={() => setMaking({ id: q.id, shapes: [] })}>{t("Vẽ hình", "Draw a figure")}</button>
                <label className="btn btn-line btn-sm cursor-pointer focus-within:outline-3 focus-within:outline-gold">{t("Thêm ảnh", "Add a picture")}<input type="file" className="sr-only" accept="image/png,image/jpeg,image/gif,image/webp" onChange={(e) => { void picture(q.id, e.target.files?.[0]); e.target.value = ""; }} /></label>
              </div>
              {images.map((m, n) => (
                <div key={m[0] + n} className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">{t("Cỡ hình", "Size of picture")} {n + 1}<input type="range" min={60} max={640} step={10} value={Number(m[2]) || 300} className="accent-navy" onChange={(e) => { const w = Number(e.target.value), h = Number(m[2]) ? Math.round((Number(m[3]) * w) / Number(m[2])) : 0; edit(q.id, { prompt: q.prompt.replace(m[0], `[[image:${m[1]}|${w}|${h}|${m[4]}]]`) }); }} /></label>
                  {drawings[m[1]] && <button type="button" className="btn btn-line btn-sm" onClick={() => setMaking({ id: q.id, token: m[0], shapes: drawings[m[1]] })}>{t("Sửa hình vẽ", "Edit the figure")}</button>}
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => edit(q.id, { prompt: q.prompt.split("\n").filter((l) => l.trim() !== m[0]).join("\n") })}>{t("Bỏ hình", "Remove picture")}</button>
                </div>
              ))}
              {q.prompt.trim() && <div lang="en" className="rounded-lg bg-mist p-3"><Rich text={q.prompt} urls={urls} />{both && q.prompt_vi && <div lang="vi" className="mt-2 text-navy-soft"><Rich text={q.prompt_vi} /></div>}</div>}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block"><span className="label">{t("Loại câu hỏi", "Type")}</span>
                  <select className="field" value={q.type} onChange={(e) => { const type = e.target.value as Row["type"]; edit(q.id, { type, answer: "", options: type === "mcq" ? ["", "", "", ""] : [], options_vi: [] }); }}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                {q.type === "truefalse" ? (
                  <label className="block"><span className="label">{t("Đáp án", "Answer")}</span><select className="field" value={q.answer} onChange={(e) => edit(q.id, { answer: e.target.value })}><option value="">–</option><option value="true">True</option><option value="false">False</option></select></label>
                ) : q.type === "mcq" ? null : (
                  <label className={`block ${q.type === "numeric" ? "" : "sm:col-span-2"}`}><span className="label">{q.type === "open" ? t("Đáp án mẫu", "Model answer") : q.type === "text" ? t("Đáp án (nhiều cách viết cách nhau bằng |)", "Answer (separate accepted wordings with |)") : t("Đáp số, ví dụ -3; 0,5; 3/4", "Answer, such as -3, 0.5, 3/4")}</span>
                    {q.type === "open" ? <textarea lang="en" className="field font-mono text-sm" rows={2} maxLength={5000} value={q.answer} onSelect={track(q.id, "answer")} onChange={(e) => edit(q.id, { answer: e.target.value })} /> : <input className="field" value={q.answer} onChange={(e) => edit(q.id, { answer: e.target.value })} />}</label>
                )}
                {q.type === "numeric" && <label className="block"><span className="label">{t("Đơn vị (nếu có)", "Unit, if any")}</span><input className="field" maxLength={40} value={q.unit} onChange={(e) => edit(q.id, { unit: e.target.value })} /></label>}
              </div>
              {q.type === "mcq" && (
                <fieldset className="space-y-2">
                  <legend className="label">{t("Phương án, chọn phương án đúng", "Options: select the right one")}</legend>
                  {q.options.map((o, n) => (
                    <div key={n} className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
                      <input type="radio" className="size-4 accent-navy" name={`right${q.id}`} checked={q.answer === String(n)} aria-label={t(`Phương án ${n + 1} đúng`, `Option ${n + 1} is right`)} onChange={() => edit(q.id, { answer: String(n) })} />
                      <input lang="en" className="field min-w-0 flex-1" maxLength={500} aria-label={t(`Phương án ${n + 1}`, `Option ${n + 1}`)} value={o} onChange={(e) => edit(q.id, { options: q.options.map((x, m) => (m === n ? e.target.value : x)) })} />
                      {both && <input lang="vi" className="field min-w-0 flex-1" maxLength={500} placeholder={t("Tiếng Việt, nếu cần", "Vietnamese, if needed")} aria-label={t(`Phương án ${n + 1} bằng tiếng Việt`, `Option ${n + 1} in Vietnamese`)} value={q.options_vi?.[n] ?? ""} onChange={(e) => edit(q.id, { options_vi: q.options.map((_, m) => (m === n ? e.target.value : (q.options_vi?.[m] ?? ""))) })} />}
                    </div>
                  ))}
                  <span className="flex gap-2">
                    {q.options.length < 6 && <button type="button" className="btn btn-line btn-sm" onClick={() => edit(q.id, { options: [...q.options, ""] })}>{t("Thêm phương án", "Add an option")}</button>}
                    {q.options.length > 2 && <button type="button" className="btn btn-danger btn-sm" onClick={() => edit(q.id, { options: q.options.slice(0, -1), options_vi: q.options_vi?.slice(0, q.options.length - 1), answer: Number(q.answer) >= q.options.length - 1 ? "" : q.answer })}>{t("Bớt phương án", "Remove one")}</button>}
                  </span>
                </fieldset>
              )}
              {area("explanation", t("Lời giải (học sinh xem sau khi nộp)", "Solution (shown after handing in)"), 2)}
              {(q.explanation.includes("$") || (q.type === "open" && q.answer.includes("$"))) && <div lang="en" className="rounded-lg bg-mist p-3 text-sm"><Rich text={[q.type === "open" ? q.answer : "", q.explanation].filter(Boolean).join("\n")} urls={urls} /></div>}
              {byAi(q) && <label className={`flex min-h-11 items-center gap-3 rounded-lg border px-4 font-semibold ${q.checked ? "border-line" : "border-gold bg-gold-soft"}`}><input type="checkbox" className="size-5 accent-navy" checked={Boolean(q.checked)} onChange={(e) => edit(q.id, { checked: e.target.checked })} />{t(`Tôi đã đọc và kiểm tra đề, đáp án câu ${i + 1}`, `I have read and checked question ${i + 1} and its answer`)}</label>}
            </li>
          );
        })}
      </ol>
      {rows.length < 60 && <button type="button" className="btn btn-line" onClick={() => setRows((l) => [...l, empty(Math.max(-1, ...l.map((r) => r.id)) + 1)])}>{t("Thêm câu hỏi", "Add a question")}</button>}
      {making && <FigureMaker initial={making.shapes} onClose={() => setMaking(null)} onDone={async (shapes, p) => { const path = await place(making.id, p.blob, "png", p.w, p.h, making.token); setDrawings((d) => ({ ...d, [path]: shapes })); setMaking(null); }} />}
    </div>
  );
}
