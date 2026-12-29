"use client";

import Form from "next/form";
import { GRADES } from "@/lib/types";
import { useT } from "../lang";

type Lesson = { key: string; label: string };
/** Search box with grade and lesson; changing a list searches at once, words wait for Enter or the button. */
export function BankFilter({ action, grade, lesson, q, lessons, fav }: { action: string; grade: number; lesson: string; q: string; lessons: Lesson[]; fav: boolean }) {
  const { t } = useT();
  return (
    <Form key={`${grade}|${lesson}|${q}|${fav}`} action={action} role="search" className="card mb-7 grid items-end gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
      <label className="block"><span className="label">{t("Lớp", "Grade")}</span>
        <select className="field" name="grade" defaultValue={grade} onChange={(e) => { const form = e.currentTarget.form!; (form.elements.namedItem("lesson") as HTMLSelectElement).value = ""; form.requestSubmit(); }}>
          <option value={0}>{t("Tất cả", "All")}</option>
          {GRADES.map((g) => <option key={g} value={g}>{t("Lớp", "Grade")} {g}</option>)}
        </select></label>
      <label className="block min-w-0"><span className="label">{t("Bài", "Lesson")}</span>
        <select className="field" name="lesson" defaultValue={lesson} onChange={(e) => e.currentTarget.form!.requestSubmit()}>
          <option value="">{t("Tất cả các bài", "All lessons")}</option>
          {lessons.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
        </select></label>
      <label className="block min-w-0"><span className="label">{t("Tìm kiếm", "Search")}</span><input className="field" type="search" name="q" maxLength={100} defaultValue={q} /></label>
      <button className="btn">{t("Tìm", "Search")}</button>
      <label className="flex min-h-9 items-center gap-3 text-sm font-semibold sm:col-span-4"><input type="checkbox" name="fav" value="1" className="size-5 accent-navy" defaultChecked={fav} onChange={(e) => e.currentTarget.form!.requestSubmit()} />{t("Chỉ hiện mục yêu thích", "Favourites only")}</label>
    </Form>
  );
}
