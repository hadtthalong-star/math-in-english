import { requestReset } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getT } from "@/lib/i18n";

export default async function Forgot() {
  const { t } = await getT();
  return (
    <>
      <h1 className="mb-5 text-2xl font-extrabold">{t("Đặt lại mật khẩu", "Reset your password")}</h1>
      <ActionForm action={requestReset} submit={t("Gửi liên kết", "Send the link")} buttonClass="btn w-full">
        <Field label="Email"><input className="field" name="email" type="email" autoComplete="email" required /></Field>
      </ActionForm>
    </>
  );
}
