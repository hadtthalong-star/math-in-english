"use client";

import { useT } from "@/components/lang";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useT();
  return (
    <main className="mx-auto max-w-md flex-1 px-4 py-16 text-center">
      <h1 className="text-2xl font-extrabold">{t("Trang này chưa tải được", "This page did not load")}</h1>
      <p className="my-4 text-navy-soft">{t("Hãy kiểm tra kết nối rồi thử lại.", "Check your connection, then try again.")}</p>
      <button className="btn" onClick={reset}>{t("Thử lại", "Try again")}</button>
    </main>
  );
}
