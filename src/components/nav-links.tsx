"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = { href: string; label: string; exact?: boolean; also?: string[] };

export function NavLinks({ links, label }: { links: NavLink[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="border-t border-white/15">
      <ul className="mx-auto flex max-w-6xl overflow-x-auto px-2 sm:px-4">
        {links.map((l) => {
          const active = path === l.href || (!l.exact && path.startsWith(`${l.href}/`)) || l.also?.some((x) => path === x || path.startsWith(`${x}/`));
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`block border-b-3 px-3 py-2.5 text-sm font-semibold whitespace-nowrap ${active ? "border-gold text-white" : "border-transparent text-white/80 hover:text-white"}`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
