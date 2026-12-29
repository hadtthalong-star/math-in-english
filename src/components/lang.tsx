"use client";

import { createContext, useContext, useTransition } from "react";
import { setLang } from "@/actions/lang";
import { makeT, type Lang } from "@/lib/lang";

const LangContext = createContext<Lang>("vi");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export function useT() {
  const lang = useContext(LangContext);
  return { lang, t: makeT(lang) };
}

export function LangSwitch() {
  const { lang } = useT();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label="Ngôn ngữ / Language" className="flex shrink-0 rounded-lg border border-white/30 p-0.5 text-sm">
      {(["vi", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          disabled={pending}
          aria-pressed={lang === l}
          aria-label={l === "vi" ? "Tiếng Việt" : "English"}
          onClick={() => start(() => setLang(l))}
          className={`min-h-8 rounded-md px-2.5 font-semibold uppercase ${lang === l ? "bg-gold text-navy-deep" : "text-white"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
