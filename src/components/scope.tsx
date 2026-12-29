"use client";

import { useState } from "react";
import type { Scope } from "@/lib/teach/test-bank";
import { GRADES } from "@/lib/types";
import { useT } from "./lang";
import { Field } from "./ui";

export type Place = { grade: number; topic: string; lesson: string };
type Names = { grade: string; topic: string; lesson: string };
type Props = { scope: Scope; value: Place; onChange: (p: Place) => void; /** Names for a form; left out where the lists only filter. */ names?: Names; need?: "topic" | "lesson" };

/** Grade, then topic or chapter, then lesson. */
export function ScopeFields({ scope, value: v, onChange, names, need }: Props) {
  const { t } = useT();
  const any = t("Tất cả", "All"), none = t("Không chọn", "None");
  return (
    <>
      <Field label={t("Lớp", "Grade")}><select className="field" name={names?.grade} value={v.grade} onChange={(e) => onChange({ grade: Number(e.target.value), topic: "", lesson: "" })}>{GRADES.map((g) => <option key={g} value={g}>{t("Lớp", "Grade")} {g}</option>)}</select></Field>
      <Field label={t("Chương / chủ đề", "Chapter / topic")}><select className="field" name={names?.topic} required={Boolean(need)} value={v.topic} onChange={(e) => onChange({ ...v, topic: e.target.value, lesson: "" })}><option value="">{names ? none : any}</option>{scope.topics.filter((x) => x.grade === v.grade).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label={t("Bài", "Lesson")}><select className="field" name={names?.lesson} required={need === "lesson"} value={v.lesson} onChange={(e) => onChange({ ...v, lesson: e.target.value })}><option value="">{names ? none : any}</option>{scope.lessons.filter((x) => v.topic && x.topic === v.topic).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
    </>
  );
}

/** Topic of any grade and one of its lessons, for the question form. */
export function TopicLesson({ scope, topic: t0, lesson: l0 }: { scope: Scope; topic: string; lesson: string }) {
  const { t } = useT();
  const [topic, setTopic] = useState(t0);
  const [lesson, setLesson] = useState(l0);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Chủ đề", "Topic")}><select className="field" name="topic_id" required value={topic} onChange={(e) => { setTopic(e.target.value); setLesson(""); }}>
        <option value="" disabled>{t("Chọn chủ đề", "Choose a topic")}</option>
        {GRADES.map((g) => <optgroup key={g} label={`${t("Lớp", "Grade")} ${g}`}>{scope.topics.filter((x) => x.grade === g).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
      </select></Field>
      <Field label={t("Bài (không bắt buộc)", "Lesson (optional)")}><select className="field" name="lesson_id" value={lesson} onChange={(e) => setLesson(e.target.value)}><option value="">{t("Không gắn với bài nào", "No lesson")}</option>{scope.lessons.filter((x) => x.topic === topic).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
    </div>
  );
}
