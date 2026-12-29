import Link from "next/link";
import { GRADES } from "@/lib/types";

export function Page({ title, intro, action, children }: { title: string; intro?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          {intro && <p className="mt-1.5 max-w-prose text-navy-soft">{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </main>
  );
}

export const Section = ({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section className="mb-9 min-w-0">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-xl border border-dashed border-[#a9b5cf] px-5 py-6 text-navy-soft">{children}</p>
);

export const Badge = ({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "gold" | "right" | "wrong" }) => (
  <span
    className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
      { plain: "bg-mist text-navy-soft", gold: "bg-gold-soft text-navy", right: "bg-[#dff3e8] text-[var(--color-right)]", wrong: "bg-[#fbe5e3] text-wrong" }[tone]
    }`}
  >
    {children}
  </span>
);

export const Stat = ({ value, label }: { value: React.ReactNode; label: string }) => (
  <div className="card py-4 sm:py-5">
    <div className="text-3xl font-extrabold tabular-nums">{value}</div>
    <div className="mt-1 text-sm text-navy-soft">{label}</div>
  </div>
);

export function GradeTabs({ current, base, label }: { current: number; base: string; label: string }) {
  return (
    <nav aria-label={label} className="mb-6 flex flex-wrap gap-2">
      {GRADES.map((g) => (
        <Link
          key={g}
          href={`${base}?grade=${g}`}
          aria-current={g === current ? "page" : undefined}
          className={`btn btn-sm ${g === current ? "" : "btn-line"}`}
        >
          {label} {g}
        </Link>
      ))}
    </nav>
  );
}

export const pickGrade = (value: string | string[] | undefined, fallback: number | null) => {
  const g = Number(value);
  return g >= 6 && g <= 9 && Number.isInteger(g) ? g : (fallback ?? 6);
};

export const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <label className="block">
    <span className="label">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-sm text-navy-soft">{hint}</span>}
  </label>
);

/** Grey blocks while a part of the page is still being read. */
export const Loading = () => (
  <div role="status" aria-label="Đang tải / Loading" className="mb-9 animate-pulse space-y-4">
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-xl bg-line/60" />)}</div>
    <div className="h-64 rounded-xl bg-line/60" />
  </div>
);

/** For loading.tsx. Only in folders without [id] pages: a page that has started to stream can no longer answer 404. */
export const PageLoading = () => (
  <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10"><div className="mb-7 h-9 w-64 animate-pulse rounded-lg bg-line/60" /><Loading /></main>
);
