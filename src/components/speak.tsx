"use client";

import { useSyncExternalStore } from "react";
import { useT } from "./lang";

const never = () => () => {};

/** Reads English aloud with the browser's own voice; hidden where unsupported. */
export function Speak({ text, label, rate = 0.85, className = "btn btn-line btn-sm" }: { text: string; label?: string; rate?: number; className?: string }) {
  const { t } = useT();
  const supported = useSyncExternalStore(never, () => "speechSynthesis" in window, () => false);
  if (!supported || !text) return null;
  return (
    <button
      type="button"
      className={className}
      aria-label={`${label ?? t("Nghe", "Listen")}: ${text}`}
      onClick={() => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-GB";
        u.rate = rate;
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      }}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="size-4 fill-current"><path d="M9 3 5 7H2v6h3l4 4z" /><path d="M12 6.5a5 5 0 0 1 0 7M14.5 4a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      {label ?? t("Nghe", "Listen")}
    </button>
  );
}
