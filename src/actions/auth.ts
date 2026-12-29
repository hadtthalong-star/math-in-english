"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { invalid, type Result } from "@/lib/action";
import { homeOf, getProfile } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:3000";
const email = z.email().max(200);
const password = z.string().min(8, "password").max(72);

export async function signIn(data: FormData): Promise<Result> {
  const { t } = await getT();
  const supabase = await db();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(data.get("email")).trim(),
    password: String(data.get("password")),
  });
  if (error?.code === "email_not_confirmed")
    return { error: t("Hãy xác nhận email trước khi đăng nhập.", "Confirm your email before signing in.") };
  if (error?.code === "invalid_credentials")
    return { error: t("Email hoặc mật khẩu không đúng.", "The email or password is not right.") };
  if (error) return { error: t("Chưa đăng nhập được. Hãy thử lại sau.", "Sign-in failed. Try again later.") };
  const next = String(data.get("next") ?? "");
  if (/^\/(?![/\\])/.test(next)) redirect(next);
  const profile = await getProfile();
  redirect(profile ? homeOf(profile.role) : "/");
}

const registration = z.object({
  full_name: z.string().trim().min(2, "required").max(120),
  email,
  password,
  grade: z.enum(["6", "7", "8", "9"]),
});

export async function signUp(data: FormData): Promise<Result> {
  const { t } = await getT();
  const parsed = registration.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { full_name, grade, ...login } = parsed.data;
  const supabase = await db();
  const { data: created, error } = await supabase.auth.signUp({
    ...login,
    options: { data: { full_name, grade }, emailRedirectTo: `${site()}/auth/callback` },
  });
  if (error?.code === "user_already_exists")
    return { error: t("Email này đã có tài khoản. Hãy đăng nhập.", "This email already has an account. Sign in instead.") };
  if (error?.code === "weak_password") return { error: t("Mật khẩu quá yếu.", "That password is too weak.") };
  if (error) return { error: t("Chưa tạo được tài khoản. Hãy thử lại sau.", "The account was not created. Try again later.") };
  if (created.session) redirect("/student");
  return { ok: t("Hãy mở email và bấm liên kết xác nhận để hoàn tất.", "Open the confirmation link we emailed you to finish.") };
}

export async function requestReset(data: FormData): Promise<Result> {
  const { t } = await getT();
  const parsed = email.safeParse(String(data.get("email")).trim());
  if (!parsed.success) return invalid(t);
  const supabase = await db();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${site()}/auth/callback?next=/reset`,
  });
  if (error) return { error: t("Chưa gửi được email. Hãy thử lại sau ít phút.", "The email was not sent. Try again in a few minutes.") };
  return { ok: t("Nếu email có tài khoản, liên kết đặt lại mật khẩu đã được gửi.", "If that email has an account, a reset link is on its way.") };
}

export async function setPassword(data: FormData): Promise<Result> {
  const { t } = await getT();
  const parsed = password.safeParse(data.get("password"));
  if (!parsed.success) return invalid(t, parsed.error);
  const supabase = await db();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error?.code === "same_password") return { error: t("Hãy chọn mật khẩu khác mật khẩu cũ.", "Choose a password you have not used before.") };
  if (error) return { error: t("Chưa đổi được mật khẩu. Hãy yêu cầu liên kết mới.", "The password was not changed. Request a new link.") };
  await supabase.auth.signOut({ scope: "others" });
  redirect("/");
}

/**
 * Signed-in change. The current password is checked here as well as by Supabase
 * (require_current_password), in case that setting is off on the live project.
 */
export async function changePassword(data: FormData): Promise<Result> {
  const { t } = await getT();
  const parsed = password.safeParse(data.get("password"));
  if (!parsed.success) return invalid(t, parsed.error);
  if (data.get("password") !== data.get("repeat"))
    return { error: t("Hai lần nhập mật khẩu mới chưa khớp.", "The new passwords do not match.") };
  const current = String(data.get("current"));
  const supabase = await db();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.email) redirect("/login");
  // A throwaway client, so the check never touches this visitor's cookies.
  const { error: wrong } = await createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).auth.signInWithPassword({ email: claims.claims.email, password: current });
  if (wrong && wrong.code !== "invalid_credentials")
    return { error: t("Chưa kiểm tra được mật khẩu. Hãy thử lại sau.", "The password could not be checked. Try again later.") };
  const { error } = wrong
    ? { error: { code: "current_password_invalid" } }
    : await supabase.auth.updateUser({ password: parsed.data, current_password: current });
  if (error?.code === "same_password") return { error: t("Mật khẩu mới phải khác mật khẩu cũ.", "The new password must be different.") };
  if (error?.code?.startsWith("current_password"))
    return { error: t("Mật khẩu hiện tại không đúng.", "The current password is not right.") };
  if (error) return { error: t("Chưa đổi được mật khẩu. Hãy thử lại sau.", "The password was not changed. Try again later.") };
  const { error: others } = await supabase.auth.signOut({ scope: "others" });
  return {
    ok: others
      ? t("Đã đổi mật khẩu, nhưng chưa đăng xuất được các thiết bị khác.", "Password changed, but other devices could not be signed out.")
      : t("Đã đổi mật khẩu và đăng xuất các thiết bị khác.", "Password changed. Other devices are signed out."),
  };
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: "local" });
  redirect("/");
}
