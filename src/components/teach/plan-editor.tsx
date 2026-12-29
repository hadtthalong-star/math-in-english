"use client";

import { useEffect, useState, useTransition } from "react";
import { aiPart } from "@/actions/zone";
import type { Piece, PlanPart } from "@/lib/teach/plan";
import { useT } from "../lang";
import { grouped, Pieces } from "./rich";

const area = "field font-mono text-sm";
const rowsFor = (s: string, min: number, wide = 90) => Math.min(18, Math.max(min, s.split("\n").reduce((n, l) => n + 1 + Math.floor(l.length / wide), 0)));

/** Leaves a warning when the page is closed with changes that were not saved. */
export function useUnsaved(changed: boolean) {
  useEffect(() => {
    if (!changed) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [changed]);
}

function PieceEditor({ piece, onChange, label }: { piece: Piece; onChange: (p: Piece) => void; label: string }) {
  const { t } = useT();
  if ("text" in piece) return <textarea lang="en" aria-label={label} className={area} rows={rowsFor(piece.text, 4)} value={piece.text} onChange={(e) => onChange({ text: e.target.value })} />;
  const { rows } = piece;
  const set = (y: number, x: number, v: string) => onChange({ rows: rows.map((r, i) => (i === y ? r.map((c, j) => (j === x ? v : c)) : r)) });
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-xl border-collapse">
          <tbody>{rows.map((r, y) => (
            <tr key={y}>
              {r.map((c, x) => <td key={x} className="border border-line p-1 align-top"><textarea lang="en" aria-label={`${label}, ${t("hàng", "row")} ${y + 1}, ${t("cột", "column")} ${x + 1}`} className={`${area} min-w-40 border-0 ${y === 0 && rows.length > 1 ? "bg-mist font-semibold" : ""}`} rows={rowsFor(c, y === 0 ? 1 : 2, 90 / r.length)} value={c} onChange={(e) => set(y, x, e.target.value)} /></td>)}
              <td className="w-10 p-1 align-top"><button type="button" className="btn btn-danger btn-sm" disabled={rows.length < 2} aria-label={t(`Xóa hàng ${y + 1}`, `Delete row ${y + 1}`)} onClick={() => onChange({ rows: rows.filter((_, i) => i !== y) })}>×</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <button type="button" className="btn btn-line btn-sm mt-2" onClick={() => onChange({ rows: [...rows, rows[0].map(() => "")] })}>{t("Thêm hàng", "Add a row")}</button>
    </div>
  );
}

export function PlanEditor({ id = "", initial, urls, ai }: { id?: string; initial: PlanPart[]; urls: Record<string, string>; /** Left out: no AI box at all. */ ai?: boolean }) {
  const { t } = useT();
  const [parts, setParts] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [ask, setAsk] = useState("");
  const [draft, setDraft] = useState<{ key: string; pieces: Piece[] } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useUnsaved(parts !== initial);

  const edit = (key: string, patch: Partial<PlanPart>) => setParts((l) => l.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const show = (key: string | null) => { setOpen(key); setAsk(""); setError(""); setDraft(null); };
  const addActivity = () => {
    const last = parts.reduce((n, p, i) => (/^(investigation|activity)/.test(p.key) ? i : n), -1);
    const no = Math.max(0, ...parts.map((p) => Number(p.key.match(/^activity(\d+)/)?.[1] ?? 0))) + 1;
    const added: PlanPart = { key: `activity${no}`, title: `Activity ${no}. `, group: parts[last].group, pieces: [{ text: "" }] };
    setParts([...parts.slice(0, last + 1), added, ...parts.slice(last + 1)]);
    show(added.key);
  };
  const suggest = (key: string) => start(async () => {
    setError(""); setDraft(null);
    try { const r = await aiPart(id, key, parts, ask); if (r.pieces) setDraft({ key, pieces: r.pieces }); else setError(r.error ?? ""); } catch { setError(t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.")); }
  });

  return (
    <div className="space-y-6">
      <input type="hidden" name="content" value={JSON.stringify(parts.map(({ key, title, pieces }) => ({ key, title, pieces })))} />
      {grouped(parts).map((g, i) => (
        <section key={i}>
          {g.group && <h2 lang="en" className="mb-3 rounded-lg bg-navy px-4 py-2.5 text-sm font-bold text-white">{g.group}</h2>}
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {g.parts.map((p) => {
              const own = /^(activity|step|launch|investigation|synthesis)/.test(p.key);
              return (
                <div key={p.key} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 lang="en" className="font-bold">{p.title}</h3>
                    <button type="button" className="btn btn-line btn-sm" aria-expanded={open === p.key} aria-label={`${open === p.key ? t("Xong", "Done") : t("Sửa", "Edit")}: ${p.title}`} onClick={() => show(open === p.key ? null : p.key)}>{open === p.key ? t("Xong", "Done") : t("Sửa", "Edit")}</button>
                  </div>
                  {open !== p.key ? (
                    <div className="mt-2">{p.pieces.some((x) => ("text" in x ? x.text.trim() : true)) ? <Pieces pieces={p.pieces} urls={urls} /> : <p className="text-navy-soft">{t("Phần này còn trống.", "This part is empty.")}</p>}</div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {own && <label className="block"><span className="label">{t("Tên phần và thời gian", "Title and time")}</span><input className="field" lang="en" value={p.title} maxLength={300} onChange={(e) => edit(p.key, { title: e.target.value })} /></label>}
                      {p.pieces.map((x, n) => <PieceEditor key={n} label={p.title} piece={x} onChange={(next) => edit(p.key, { pieces: p.pieces.map((y, m) => (m === n ? next : y)) })} />)}
                      {JSON.stringify(p.pieces).includes("[[image:") && <p className="text-sm text-navy-soft">{t("Dòng [[image:…]] là hình của tài liệu gốc. Giữ nguyên dòng này để giữ hình.", "A line [[image:…]] is a picture from the original. Leave it as it is to keep the picture.")}</p>}
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-line btn-sm" onClick={() => edit(p.key, { pieces: [...p.pieces, { text: "" }] })}>{t("Thêm đoạn văn bản", "Add text")}</button>
                        <button type="button" className="btn btn-line btn-sm" onClick={() => edit(p.key, { pieces: [...p.pieces, { rows: [["", ""], ["", ""]] }] })}>{t("Thêm bảng", "Add a table")}</button>
                        {p.pieces.length > 1 && <button type="button" className="btn btn-danger btn-sm" onClick={() => edit(p.key, { pieces: p.pieces.slice(0, -1) })}>{t("Xóa đoạn cuối", "Delete the last block")}</button>}
                        {/^activity/.test(p.key) && <button type="button" className="btn btn-danger btn-sm" onClick={() => { if (window.confirm(t(`Xóa “${p.title}”?`, `Delete “${p.title}”?`))) setParts((l) => l.filter((y) => y.key !== p.key)); }}>{t("Xóa hoạt động", "Delete activity")}</button>}
                      </div>
                      <div className="rounded-lg bg-mist p-3"><p className="mb-1 text-xs font-semibold text-navy-soft">{t("Xem trước", "Preview")}</p><Pieces pieces={p.pieces} urls={urls} /></div>
                      {ai !== undefined && <div className="rounded-lg border border-line p-3">
                        <p className="font-semibold">AI Lesson Assistant</p>
                        {ai ? (
                          <>
                            <label className="mt-2 block"><span className="label">{t("Muốn AI làm gì với phần này?", "What should AI do with this part?")}</span>
                              <textarea className="field" rows={2} maxLength={3000} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={t("Ví dụ: rút gọn còn 5 phút, thêm câu hỏi gợi mở", "For example: cut to 5 minutes, add guiding questions")} /></label>
                            <button type="button" className="btn btn-sm mt-2" disabled={pending || !ask.trim()} onClick={() => suggest(p.key)}>{pending ? t("AI đang viết…", "AI is writing…") : t("Đề xuất", "Suggest")}</button>
                          </>
                        ) : <p className="text-sm text-navy-soft">{t("AI chưa bật: máy chủ chưa có khóa ANTHROPIC_API_KEY.", "AI is off: the server has no ANTHROPIC_API_KEY.")}</p>}
                        <p role="status" className="mt-2 text-sm font-semibold text-wrong empty:hidden">{error}</p>
                        {draft?.key === p.key && (
                          <div className="mt-3 space-y-3 rounded-lg bg-gold-soft p-3">
                            <p className="text-sm font-semibold">{t("Bản đề xuất. Hãy đọc kỹ trước khi dùng.", "Suggested text. Read it carefully before using it.")}</p>
                            <Pieces pieces={draft.pieces} urls={urls} />
                            <div className="flex gap-2">
                              <button type="button" className="btn btn-sm" onClick={() => { edit(p.key, { pieces: draft.pieces }); setDraft(null); }}>{t("Dùng bản này", "Use this")}</button>
                              <button type="button" className="btn btn-line btn-sm" onClick={() => setDraft(null)}>{t("Bỏ qua", "Discard")}</button>
                            </div>
                          </div>
                        )}
                      </div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {g.parts.some((p) => p.key === "investigation") && <button type="button" className="btn btn-line btn-sm mt-3" onClick={addActivity}>{t("Thêm hoạt động vào Phase 2", "Add an activity to Phase 2")}</button>}
        </section>
      ))}
    </div>
  );
}
