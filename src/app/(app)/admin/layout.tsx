import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireUser("admin");
  const { t } = await getT();
  return (
    <>
      <nav aria-label="Admin" className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl gap-6 px-4 py-3 text-sm sm:px-6">
          <Link className="link" href="/admin">{t("Tổng quan", "Overview")}</Link>
          <Link className="link" href="/admin/users">{t("Người dùng", "Users")}</Link>
          <Link className="link" href="/admin/topics">{t("Chủ đề", "Topics")}</Link>
        </div>
      </nav>
      {children}
    </>
  );
}
