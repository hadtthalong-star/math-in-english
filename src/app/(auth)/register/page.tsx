import Link from "next/link";
import { signUp } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getT } from "@/lib/i18n";
import { GRADES } from "@/lib/types";

export default async function Register() {
  const { t } = await getT();
  return (
    <>
      <h1 className="mb-2 text-2xl font-extrabold">{t("Tạo tài khoản", "Create an account")}</h1>
      <p className="mb-5 text-sm text-navy-soft">
        {t("Tài khoản mới là tài khoản học sinh. Giáo viên đăng ký tại đây rồi nhờ quản trị viên cấp quyền.", "New accounts are student accounts. Teachers register here, then ask an administrator for teacher access.")}
      </p>
      <ActionForm action={signUp} submit={t("Tạo tài khoản", "Create account")} buttonClass="btn w-full">
        <Field label={t("Họ và tên", "Full name")}><input className="field" name="full_name" autoComplete="name" required minLength={2} maxLength={120} /></Field>
        <Field label="Email"><input className="field" name="email" type="email" autoComplete="email" required /></Field>
        <Field label={t("Mật khẩu", "Password")} hint={t("Ít nhất 8 ký tự", "At least 8 characters")}>
          <input className="field" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} />
        </Field>
        <Field label={t("Lớp", "Grade")}>
          <select className="field" name="grade" required>{GRADES.map((g) => <option key={g} value={g}>{t("Lớp", "Grade")} {g}</option>)}</select>
        </Field>
      </ActionForm>
      <p className="mt-6 text-sm"><Link className="link" href="/login">{t("Đã có tài khoản? Đăng nhập", "Already registered? Sign in")}</Link></p>
    </>
  );
}
