import { setPassword } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getT } from "@/lib/i18n";

export default async function Reset() {
  const { t } = await getT();
  return (
    <>
      <h1 className="mb-5 text-2xl font-extrabold">{t("Chọn mật khẩu mới", "Choose a new password")}</h1>
      <ActionForm action={setPassword} submit={t("Lưu mật khẩu", "Save password")} buttonClass="btn w-full">
        <Field label={t("Mật khẩu mới", "New password")} hint={t("Ít nhất 8 ký tự", "At least 8 characters")}>
          <input className="field" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
        </Field>
      </ActionForm>
    </>
  );
}
