"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { GRADES } from "@/lib/types";
import { useT } from "../lang";
import { Field } from "../ui";

export type LessonOption = { key: string; grade: number; chapter: number; name: string; ready: boolean };

/** Grade, then chapter, then lesson; the page then loads what is approved for it. */
export function LessonChooser({ lessons, grade: g0, lesson: l0 }: { lessons: LessonOption[]; grade: number; lesson: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [grade, setGrade] = useState(g0);
  const [chapter, setChapter] = useState(lessons.find((l) => l.key === l0)?.chapter ?? -1);
  const [lesson, setLesson] = useState(l0);
  const go = (g: number, key: string) => start(() => router.replace(`/teacher/worksheets?${new URLSearchParams({ grade: String(g), ...(key && { lesson: key }) })}`, { scroll: false }));
  const inGrade = lessons.filter((l) => l.grade === grade);
  const chapters = [...new Set(inGrade.map((l) => l.chapter))].sort((a, b) => a - b);
  return (
    <div className="grid gap-4 sm:grid-cols-[8rem_12rem_1fr]" aria-busy={pending}>
      <Field label={t("Lớp", "Grade")}><select className="field" value={grade} onChange={(e) => { const g = Number(e.target.value); setGrade(g); setChapter(-1); setLesson(""); go(g, ""); }}>{GRADES.map((g) => <option key={g} value={g}>{t("Lớp", "Grade")} {g}</option>)}</select></Field>
      <Field label={t("Chương", "Chapter")}><select className="field" value={chapter} onChange={(e) => { setChapter(Number(e.target.value)); if (lesson) go(grade, ""); setLesson(""); }}><option value={-1}>{t("Chọn chương", "Choose")}</option>{chapters.map((c) => <option key={c} value={c}>{c ? `${t("Chương", "Chapter")} ${c}` : t("Phần khác", "Other")}</option>)}</select></Field>
      <Field label={t("Bài", "Lesson")}><select className="field" value={lesson} disabled={chapter < 0} onChange={(e) => { setLesson(e.target.value); go(grade, e.target.value); }}><option value="">{t("Chọn bài", "Choose a lesson")}</option>{inGrade.filter((l) => l.chapter === chapter).map((l) => <option key={l.key} value={l.key}>{l.name}{l.ready ? "" : t(" (chưa có học liệu duyệt)", " (nothing approved yet)")}</option>)}</select></Field>
    </div>
  );
}
