import { Header } from "@/components/header";
import { Page } from "@/components/ui";
import { getProfile } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export default async function Locked() {
  const { t } = await getT();
  return (
    <>
      <Header profile={await getProfile()} />
      <Page title={t("Tài khoản đang bị khóa", "This account is locked")} intro={t("Hãy liên hệ quản trị viên của Tổ Tự nhiên để mở lại.", "Contact the Natural Sciences department's administrator to reopen it.")}>{null}</Page>
    </>
  );
}
