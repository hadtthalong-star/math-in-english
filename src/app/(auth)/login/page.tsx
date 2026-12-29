import Link from "next/link";
import { signIn } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { getT } from "@/lib/i18n";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { t } = await getT();
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="mb-5 text-2xl font-extrabold">{t("Đăng nhập", "Sign in")}</h1>
      {error === "link" && (
        <p role="alert" className="mb-4 rounded-lg bg-gold-soft px-4 py-3 text-sm">
          {t("Liên kết đã hết hạn hoặc được mở ở trình duyệt khác. Hãy yêu cầu liên kết mới.", "That link has expired or was opened in another browser. Request a new one.")}
        </p>
      )}
      <ActionForm action={signIn} submit={t("Đăng nhập", "Sign in")} buttonClass="btn w-full">
        <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />
        <Field label="Email"><input className="field" name="email" type="email" autoComplete="email" required /></Field>
        <Field label={t("Mật khẩu", "Password")}><input className="field" name="password" type="password" autoComplete="current-password" required /></Field>
      </ActionForm>
      <div className="mt-6 flex flex-wrap justify-between gap-3 text-sm">
        <Link className="link" href="/register">{t("Tạo tài khoản học sinh", "Create a student account")}</Link>
        <Link className="link" href="/forgot">{t("Quên mật khẩu", "Forgot password")}</Link>
      </div>
    </>
  );
}
