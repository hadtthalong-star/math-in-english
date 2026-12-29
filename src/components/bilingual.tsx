"use client";

import { useState } from "react";
import { useT } from "./lang";

/** English first; the Vietnamese version opens on request. */
export function Bilingual({ en, vi }: { en: React.ReactNode; vi: React.ReactNode }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="btn btn-line btn-sm mb-4" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t("Ẩn bản tiếng Việt", "Hide Vietnamese") : t("Xem bản tiếng Việt", "Show Vietnamese")}
      </button>
      <div className={open ? "grid gap-8 lg:grid-cols-2" : ""}>
        <div className="min-w-0">{en}</div>
        {open && <div className="min-w-0 border-line max-lg:border-t max-lg:pt-6 lg:border-l lg:pl-8">{vi}</div>}
      </div>
    </div>
  );
}
