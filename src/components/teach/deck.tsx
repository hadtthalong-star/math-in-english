"use client";

import { useEffect, useRef, useState } from "react";
import type { Slide } from "@/lib/teach/slides";
import { useT } from "../lang";
import { MathInline } from "../math-text";
import { Speak } from "../speak";
import { Pieces } from "./rich";

/** Choose slides first, on the teacher's own screen; then a full-screen show with nothing but the chosen ones. */
export function Deck({ slides, urls, back }: { slides: Slide[]; urls: Record<string, string>; back: string }) {
  const { t } = useT();
  const [picked, setPicked] = useState<Set<number>>(() => new Set(slides.flatMap((s, i) => (s.teacher ? [] : [i]))));
  const [at, setAt] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const show = slides.filter((_, i) => picked.has(i));
  const live = at !== null;

  useEffect(() => {
    if (!live) return;
    const el = stage.current;
    el?.focus();
    el?.requestFullscreen?.().catch(() => {});
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) { if (e.key === " " && e.target instanceof HTMLButtonElement) return; e.preventDefault(); setAt((n) => (n === null ? n : Math.min(n + 1, show.length - 1))); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); setAt((n) => (n === null ? n : Math.max(n - 1, 0))); }
      else if (e.key === "Escape") setAt(null);
    };
    // Leaving full screen with Esc never reaches the key handler.
    let entered = false;
    const full = () => { if (document.fullscreenElement) entered = true; else if (entered) setAt(null); };
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", full);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", full);
      document.body.style.overflow = "";
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [live, show.length]);

  if (live) {
    const s = show[at];
    return (
      <div ref={stage} tabIndex={-1} role="dialog" aria-modal aria-label={t("Trình chiếu", "Presentation")} className="fixed inset-0 z-50 flex flex-col bg-white text-navy outline-none">
        <div className="h-1.5 bg-line"><div className="h-full bg-gold" style={{ width: `${((at + 1) / show.length) * 100}%` }} /></div>
        <div key={at} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-8 sm:px-16 sm:py-12" lang="en" aria-live="polite">
          {s.sub && !s.big && <p className="mb-2 text-sm font-semibold text-navy-soft sm:text-base">{s.sub}</p>}
          <h2 className={s.big ? "mt-auto text-center text-4xl font-extrabold sm:text-7xl" : "mb-6 text-2xl font-extrabold sm:text-4xl"}><MathInline text={s.title} /></h2>
          {s.big && s.sub && <p className="mt-4 text-center text-xl text-navy-soft sm:text-3xl">{s.sub}</p>}
          <div className={`text-lg sm:text-2xl ${s.big ? "mx-auto mt-8 mb-auto max-w-4xl text-center" : ""}`}><Pieces pieces={s.pieces} urls={urls} size="text-base sm:text-xl" />{s.say && <div className="mt-6"><Speak text={s.say} /></div>}</div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
          <button type="button" className="btn btn-line btn-sm" onClick={() => setAt(null)}>{t("Kết thúc", "End")}</button>
          <span className="tabular-nums">{at + 1} / {show.length}</span>
          <span className="flex gap-2">
            <button type="button" className="btn btn-line btn-sm" disabled={at === 0} onClick={() => setAt(at - 1)}>{t("Trước", "Back")}</button>
            <button type="button" className="btn btn-sm" disabled={at === show.length - 1} onClick={() => setAt(at + 1)}>{t("Tiếp", "Next")}</button>
          </span>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-gold" disabled={!show.length} onClick={() => setAt(0)}>{t(`Bắt đầu trình chiếu (${show.length} trang)`, `Start (${show.length} slides)`)}</button>
        <a className="btn btn-line" href={back}>{t("Quay lại", "Back")}</a>
      </div>
      <p className="mb-4 max-w-prose text-navy-soft">{t("Chọn trang muốn chiếu. Trang có nhãn “Dành cho giáo viên” chứa đáp án hoặc ghi chú và mặc định không chiếu. Hãy xem lướt trước khi bắt đầu, vì máy chỉ nhận ra đáp án khi tài liệu ghi rõ.", "Choose the slides to show. Slides marked “For the teacher” hold answers or notes and are left out by default. Look through them first: answers are recognised only where the document labels them.")}</p>
      <ol className="grid gap-4 md:grid-cols-2">
        {slides.map((s, i) => (
          <li key={i} className={`card p-4 sm:p-4 ${picked.has(i) ? "border-navy" : "bg-mist"}`}>
            <label className="flex min-h-9 items-center gap-3 font-semibold">
              <input type="checkbox" className="size-5 shrink-0 accent-navy" checked={picked.has(i)} onChange={() => setPicked((p) => { const n = new Set(p); if (!n.delete(i)) n.add(i); return n; })} />
              <span lang="en" className="min-w-0"><MathInline text={s.title} /></span>
              {s.teacher && <span className="ml-auto rounded-md bg-gold-soft px-2 py-0.5 text-xs">{t("Dành cho giáo viên", "For the teacher")}</span>}
            </label>
            <div className="mt-2 max-h-40 overflow-y-auto text-sm" tabIndex={0} role="group" aria-label={s.title}><Pieces pieces={s.pieces} urls={urls} /></div>
          </li>
        ))}
      </ol>
    </>
  );
}
