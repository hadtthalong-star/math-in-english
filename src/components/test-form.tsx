"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { drawForTest, findQuestions } from "@/actions/teach";
import type { BankQuestion, Filter, Scope } from "@/lib/teach/test-bank";
import { KIND, KINDS, SKILL, SKILL_SHORT, SKILLS, typeName, type TestKind } from "@/lib/tests";
import type { QuestionType, Skill } from "@/lib/types";
import { useT } from "./lang";
import { MathInline } from "./math-text";
import { shortPrompt } from "./prompt";
import { ScopeFields, type Place } from "./scope";
import { Badge, Field } from "./ui";

type Row = Pick<BankQuestion, "id" | "prompt_en" | "skill" | "type" | "practice" | "source_label">;
type Picked = Row & { points: number };
const TYPES: QuestionType[] = ["mcq", "truefalse", "numeric", "text", "open"];

/** Kind, place in the programme and time limit, followed by the questions; the bank below follows the place chosen above. */
export function TestFields({ scope, kind: k0, place: p0, minutes: m0, initial, locked, children }: { scope: Scope; kind: TestKind; place: Place; minutes: number; initial: Picked[]; locked: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const [kind, setKind] = useState(k0);
  const [place, setPlace] = useState(p0);
  const [minutes, setMinutes] = useState(String(m0));
  const [filter, setFilter] = useState<Filter>({ ...p0, skill: "", type: "", q: "" });
  const move = (p: Place) => { setPlace(p); setFilter((f) => ({ ...f, ...p })); };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("Loại bài kiểm tra", "Kind of test")} hint={t(KIND[kind].vi, KIND[kind].en)}><select className="field" name="kind" value={kind} onChange={(e) => { const next = e.target.value as TestKind; if (minutes === String(KIND[kind].minutes)) setMinutes(String(KIND[next].minutes)); setKind(next); }}>{KINDS.map((k) => <option key={k} value={k}>{KIND[k].name}</option>)}</select></Field>
        <ScopeFields scope={scope} value={place} onChange={move} names={{ grade: "grade", topic: "topic_id", lesson: "lesson_id" }} need={kind === "lesson" || kind === "exit" ? "lesson" : kind === "chapter" ? "topic" : undefined} />
        <Field label={t("Thời gian (phút)", "Time limit (minutes)")}><input className="field" type="number" name="duration_minutes" min={1} max={180} required value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
        {children}
      </div>
      <QuestionPicker scope={scope} filter={filter} setFilter={setFilter} initial={initial} locked={locked} />
    </>
  );
}

function QuestionPicker({ scope, filter, setFilter, initial, locked }: { scope: Scope; filter: Filter; setFilter: (f: Filter) => void; initial: Picked[]; locked: boolean }) {
  const { t } = useT();
  const [picked, setPicked] = useState(initial);
  const [found, setFound] = useState<{ rows: BankQuestion[]; total: number }>({ rows: [], total: 0 });
  const [want, setWant] = useState<Record<Skill, number>>({ word: 0, sentence: 0, paragraph: 0, math: 0 });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawing, start] = useTransition();
  const last = useRef(0);

  useEffect(() => {
    if (locked) return;
    const turn = ++last.current;
    const id = setTimeout(async () => {
      setBusy(true);
      const r = await findQuestions(filter).catch(() => ({ error: "x" }) as { rows?: BankQuestion[]; total?: number; error?: string });
      // An answer to an older search must not replace a newer one.
      if (turn !== last.current) return;
      setBusy(false);
      if (r.rows) { setFound({ rows: r.rows, total: r.total ?? 0 }); setNote(""); } else setNote(t("Chưa tìm được. Hãy thử lại.", "The search failed. Try again."));
    }, 250);
    return () => clearTimeout(id);
  }, [filter, locked, t]);

  const has = new Set(picked.map((p) => p.id));
  const add = (rows: Row[]) => setPicked((p) => [...p, ...rows.filter((r) => !p.some((x) => x.id === r.id)).map((r) => ({ ...r, points: 1 }))]);
  const shift = (i: number, by: number) => setPicked((p) => { const next = [...p]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; });
  const total = picked.reduce((s, p) => s + (p.points || 0), 0);
  const open = found.rows.filter((q) => !has.has(q.id));
  const tags = (q: Row) => <span className="mt-1 flex flex-wrap items-center gap-1.5"><Badge tone="gold">{SKILL_SHORT[q.skill]}</Badge><Badge>{typeName(q.type, t)}</Badge>{q.practice && <Badge>{t("Luyện tập", "Practice")}</Badge>}{q.source_label && <span className="min-w-0 text-xs text-navy-soft">{t("Bản gốc", "Original")}: {q.source_label}</span>}</span>;
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="label">{t(`Câu hỏi: ${picked.length} câu, ${total} điểm`, `Questions: ${picked.length}, ${total} points`)}</legend>
      <input type="hidden" name="questions" value={locked ? "null" : JSON.stringify(picked.map(({ id, points }) => ({ id, points })))} />
      {picked.length > 0 && <p className="text-sm text-navy-soft">{SKILLS.map((s) => `${SKILL_SHORT[s]}: ${picked.filter((p) => p.skill === s).reduce((n, p) => n + (p.points || 0), 0)}`).join(", ")} {t("điểm", "points")}</p>}
      {locked && <p className="text-sm text-navy-soft">{t("Đã có học sinh làm bài nên danh sách câu hỏi được giữ nguyên.", "Students have taken this test, so its questions are locked.")}</p>}
      <ol className="space-y-2">
        {picked.map((p, i) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
            <span className="font-bold">{i + 1}.</span>
            <span className="min-w-48 flex-1 wrap-anywhere" lang="en"><MathInline text={shortPrompt(p.prompt_en)} />{tags(p)}</span>
            <label className="flex items-center gap-2 text-sm">
              {t("Điểm", "Points")}
              <input className="field w-20 py-1.5" type="number" min={0.25} max={100} step={0.25} required disabled={locked} value={p.points || ""} onChange={(e) => setPicked(picked.map((x) => (x.id === p.id ? { ...x, points: Number(e.target.value) } : x)))} />
            </label>
            {!locked && (
              <span className="flex gap-1">
                <button type="button" className="btn btn-line btn-sm" disabled={i === 0} onClick={() => shift(i, -1)} aria-label={t("Chuyển lên", "Move up")}>↑</button>
                <button type="button" className="btn btn-line btn-sm" disabled={i === picked.length - 1} onClick={() => shift(i, 1)} aria-label={t("Chuyển xuống", "Move down")}>↓</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}>{t("Bỏ", "Remove")}</button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!locked && (
        <div role="group" aria-label={t("Ngân hàng câu hỏi", "Question bank")} className="space-y-5 rounded-lg bg-mist p-4">
          <div>
            <p className="label">{t("Thêm từ ngân hàng câu hỏi", "Add from the question bank")}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <ScopeFields scope={scope} value={filter} onChange={(p) => setFilter({ ...filter, ...p })} />
              <Field label={t("Kĩ năng", "Skill")}><select className="field" value={filter.skill} onChange={(e) => setFilter({ ...filter, skill: e.target.value })}><option value="">{t("Tất cả", "All")}</option>{SKILLS.map((s) => <option key={s} value={s}>{t(...SKILL[s])}</option>)}</select></Field>
              <Field label={t("Dạng câu", "Type")}><select className="field" value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value })}><option value="">{t("Tất cả", "All")}</option>{TYPES.map((x) => <option key={x} value={x}>{typeName(x, t)}</option>)}</select></Field>
              <Field label={t("Tìm câu hỏi", "Search questions")}><input className="field" type="search" maxLength={200} value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} /></Field>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-white p-4">
            <p className="font-semibold">{t("Rút ngẫu nhiên theo kĩ năng", "Draw at random by skill")}</p>
            <p className="mb-3 text-sm text-navy-soft">{t("Lấy trong lớp, chương, bài đang chọn ở trên; không lấy câu luyện tập.", "From the grade, chapter and lesson chosen above; practice questions are left out.")}</p>
            <div className="flex flex-wrap items-end gap-3">
              {SKILLS.map((s) => <label key={s} className="block text-sm"><span className="mb-1 block font-semibold">{SKILL_SHORT[s]}</span><input className="field w-20 py-2" type="number" min={0} max={50} value={want[s]} onChange={(e) => setWant({ ...want, [s]: Math.min(50, Math.max(0, Math.trunc(Number(e.target.value)) || 0)) })} /></label>)}
              <button type="button" className="btn btn-sm" disabled={drawing || !SKILLS.some((s) => want[s])} onClick={() => start(async () => {
                const r = await drawForTest(filter, want, picked.map((p) => p.id)).catch(() => ({ rows: undefined, error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") }));
                if (r.rows) add(r.rows);
                setNote(r.error ?? "");
              })}>{drawing ? t("Đang rút…", "Drawing…") : t("Rút câu", "Draw")}</button>
            </div>
          </div>
          <p role="status" className="text-sm font-semibold text-wrong empty:hidden">{note}</p>
          <ul className="max-h-96 space-y-2 overflow-y-auto" aria-busy={busy}>
            {open.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white p-3">
                <span className="min-w-0 wrap-anywhere" lang="en"><MathInline text={shortPrompt(q.prompt_en)} />{tags(q)}</span>
                <button type="button" className="btn btn-line btn-sm" onClick={() => add([q])}>{t("Thêm", "Add")}</button>
              </li>
            ))}
            {!open.length && !busy && <li className="text-sm text-navy-soft">{t("Không còn câu hỏi phù hợp.", "No matching questions.")}</li>}
          </ul>
          {found.total > found.rows.length && <p className="text-sm text-navy-soft">{t(`Đang hiện ${found.rows.length} trong ${found.total} câu. Hãy lọc hẹp hơn để thấy câu khác.`, `Showing ${found.rows.length} of ${found.total}. Narrow the filters to see others.`)}</p>}
        </div>
      )}
    </fieldset>
  );
}
