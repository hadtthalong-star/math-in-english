import Link from "next/link";
import { signOut } from "@/actions/auth";
import { homeOf } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import type { Profile } from "@/lib/types";
import { LangSwitch } from "./lang";
import { NavLinks } from "./nav-links";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3 text-white">
      <svg aria-hidden viewBox="0 0 44 40" className="h-9 w-auto"><path d="M2 24l6-3 7 15L25 5h17" fill="none" stroke="#f6b91b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg>
      <span className="leading-tight whitespace-nowrap">
        <span className="block font-extrabold">Math in English</span>
        <span className="block text-xs text-white/80">UK Academy Hạ Long</span>
      </span>
    </Link>
  );
}

export async function Header({ profile }: { profile: Profile | null }) {
  const { t } = await getT();
  const lessons = { href: "/lessons", label: t("Bài học", "Lessons") };
  const glossary = { href: "/glossary", label: t("Từ vựng", "Glossary") };
  const staff = [
    { href: "/teacher", label: "Teacher Zone", exact: true, also: ["bank", "classroom", "view", "docs", "assistant", "worksheets", "favourites", "present", "assign", "tasks", "log", "classes", "students"].map((x) => `/teacher/${x}`) },
    lessons,
    { href: "/teacher/materials", label: t("Học liệu", "Materials") },
    glossary,
    { href: "/teacher/questions", label: t("Ngân hàng câu hỏi", "Question bank") },
    { href: "/teacher/tests", label: "Test Center" },
    { href: "/teacher/projects", label: "Mini Projects" },
  ];
  const links = !profile?.active
    ? []
    : profile.role === "student"
      ? [
          { href: homeOf("student"), label: "Student Zone" },
          { href: "/tasks", label: t("Nhiệm vụ", "Tasks") },
          lessons,
          { href: "/materials", label: t("Học liệu", "Materials") },
          { href: "/practice", label: t("Luyện tập", "Practice") },
          glossary,
          { href: "/tests", label: "Test Center" },
          { href: "/projects", label: "Mini Projects" },
          { href: "/progress", label: t("Tiến độ", "Progress") },
        ]
      : profile.role === "admin"
        ? [{ href: "/admin", label: "Admin" }, ...staff]
        : staff;
  return (
    <header className="bg-navy text-white print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Brand />
        <div className="flex items-center gap-3">
          {profile && <Link href="/account" className="text-sm font-semibold underline-offset-4 hover:underline"><span className="sm:hidden">{t("Tài khoản", "Account")}</span><span className="hidden sm:inline">{profile.full_name || profile.email}</span></Link>}
          <LangSwitch />
          {profile ? (
            <form action={signOut} className="max-sm:hidden">
              <button className="min-h-9 text-sm font-semibold underline-offset-4 hover:underline">{t("Đăng xuất", "Sign out")}</button>
            </form>
          ) : (
            <Link href="/login" className="btn btn-gold btn-sm whitespace-nowrap max-sm:hidden">{t("Đăng nhập", "Sign in")}</Link>
          )}
        </div>
      </div>
      {links.length > 0 && <NavLinks links={links} label={t("Điều hướng chính", "Main")} />}
    </header>
  );
}
