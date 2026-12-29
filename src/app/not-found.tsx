import Link from "next/link";
import { getT } from "@/lib/i18n";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="mx-auto max-w-md flex-1 px-4 py-16 text-center">
      <h1 className="mb-6 text-2xl font-extrabold">{t("Không tìm thấy nội dung này", "This page does not exist")}</h1>
      <Link className="btn" href="/">{t("Về trang chủ", "Go to the home page")}</Link>
    </main>
  );
}
