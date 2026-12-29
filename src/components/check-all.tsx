"use client";

import { useRef } from "react";

/** A titled group of checkboxes with one box that sets them all. */
export function CheckAll({ title, label, children }: { title: string; label: string; children: React.ReactNode }) {
  const box = useRef<HTMLElement>(null);
  return (
    <section ref={box}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <label className="flex min-h-9 items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-5 accent-navy" aria-label={`${label}: ${title}`} onChange={(e) => box.current?.querySelectorAll<HTMLInputElement>('ul input[type="checkbox"]:not(:disabled)').forEach((x) => { x.checked = e.currentTarget.checked; })} />{label}</label>
      </div>
      {children}
    </section>
  );
}
