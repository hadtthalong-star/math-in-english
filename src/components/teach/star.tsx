"use client";

import { useOptimistic, useTransition } from "react";
import { setFavourite, type Favourite } from "@/actions/zone";
import { useT } from "../lang";

export function Star({ item, on, label }: { item: Favourite; on: boolean; label?: boolean }) {
  const { t } = useT();
  const [, start] = useTransition();
  const [lit, setLit] = useOptimistic(on);
  const text = lit ? t("Bỏ yêu thích", "Remove favourite") : t("Lưu yêu thích", "Save as favourite");
  return (
    <button
      type="button" aria-pressed={lit} aria-label={`${text}: ${item.title}`} title={text}
      className={label ? "btn btn-line" : "inline-flex size-9 items-center justify-center rounded-lg hover:bg-gold-soft"}
      onClick={() => start(async () => { setLit(!lit); await setFavourite(item, !lit); })}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill={lit ? "#f6b91b" : "none"} stroke={lit ? "#a87800" : "currentColor"} strokeWidth="1.8" strokeLinejoin="round"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z" /></svg>
      {label && text}
    </button>
  );
}
