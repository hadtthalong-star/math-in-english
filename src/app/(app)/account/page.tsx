import { changePassword, signOut } from "@/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Field, Page, Section } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";

export default async function Account() {
  const user = await requireUser();
  const { t } = await getT();
  const role = { student: t("Học sinh", "Student"), teacher: t("Giáo viên", "Teacher"), admin: t("Quản trị viên", "Administrator") }[user.role];
  const facts = [
    [t("Họ và tên", "Full name"), user.full_name],
    ["Email", user.email],
    [t("Vai trò", "Role"), role],
    ...(user.role === "student" ? [[t("Lớp", "Grade"), user.grade ?? "–"]] : []),
  ];
  return (
    <Page title={t("Tài khoản", "Account")}>
      <div className="grid items-start gap-x-8 lg:grid-cols-2">
        <Section title={t("Thông tin", "Details")}>
          <div className="card">
            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-3">
              {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-navy-soft">{k}</dt><dd className="min-w-0 font-semibold wrap-anywhere">{v}</dd></div>)}
            </dl>
            <p className="mt-5 text-sm text-navy-soft">{t("Cần sửa thông tin hoặc đổi vai trò? Hãy liên hệ quản trị viên.", "To correct these details or change your role, contact an administrator.")}</p>
            <form action={signOut} className="mt-5"><button className="btn btn-line">{t("Đăng xuất khỏi thiết bị này", "Sign out on this device")}</button></form>
          </div>
        </Section>
        <Section title={t("Đổi mật khẩu", "Change password")}>
          <div className="card">
            <ActionForm action={changePassword} submit={t("Đổi mật khẩu", "Change password")} reset>
              <Field label={t("Mật khẩu hiện tại", "Current password")}><input className="field" name="current" type="password" autoComplete="current-password" required /></Field>
              <Field label={t("Mật khẩu mới", "New password")} hint={t("Ít nhất 8 ký tự", "At least 8 characters")}><input className="field" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></Field>
              <Field label={t("Nhập lại mật khẩu mới", "Repeat the new password")}><input className="field" name="repeat" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></Field>
            </ActionForm>
          </div>
        </Section>
      </div>
    </Page>
  );
}
