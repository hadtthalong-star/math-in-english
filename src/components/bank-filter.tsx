"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Filter, Scope } from "@/lib/teach/test-bank";
import { SKILL, SKILLS, typeName } from "@/lib/tests";
import { useT } from "./lang";
import { ScopeFields } from "./scope";
import { Field } from "./ui";

/** Lists apply at once; words wait for Enter or the button. */
export function QuestionFilter({ scope, value, only }: { scope: Scope; value: Filter; /** Page that needs a lesson and nothing else. */ only?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [f, setF] = useState(value);
  const [pending, start] = useTransition();
  const go = (next: Filter) => {
    setF(next);
    start(() => router.replace(`?${new URLSearchParams(Object.entries(next).filter(([, v]) => v).map(([k, v]) => [k, String(v)]))}`, { scroll: false }));
  };
  return (
    <form role="search" aria-busy={pending} className="card mb-6 grid items-end gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); go(f); }}>
      <ScopeFields scope={scope} value={f} onChange={(p) => go({ ...f, ...p })} />
      {!only && (
        <>
          <Field label={t("Kĩ năng", "Skill")}><select className="field" value={f.skill} onChange={(e) => go({ ...f, skill: e.target.value })}><option value="">{t("Tất cả", "All")}</option>{SKILLS.map((s) => <option key={s} value={s}>{t(...SKILL[s])}</option>)}</select></Field>
          <Field label={t("Dạng câu", "Type")}><select className="field" value={f.type} onChange={(e) => go({ ...f, type: e.target.value })}><option value="">{t("Tất cả", "All")}</option>{(["mcq", "truefalse", "numeric", "text", "open"] as const).map((x) => <option key={x} value={x}>{typeName(x, t)}</option>)}</select></Field>
          <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Field label={t("Tìm câu hỏi", "Search questions")}><input className="field" type="search" maxLength={200} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></Field></div><button className="btn">{t("Tìm", "Search")}</button></div>
        </>
      )}
    </form>
  );
}
