"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ZoneNav({ links, label }: { links: { href: string; label: string }[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="border-b border-line bg-white print:hidden">
      <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:flex-wrap sm:px-6">
        {links.map((l) => {
          const on = path === l.href || path.startsWith(`${l.href}/`);
          return <li key={l.href}><Link href={l.href} aria-current={on ? "page" : undefined} className={`block rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap ${on ? "bg-gold-soft" : "text-navy-soft hover:bg-mist hover:text-navy"}`}>{l.label}</Link></li>;
        })}
      </ul>
    </nav>
  );
}
