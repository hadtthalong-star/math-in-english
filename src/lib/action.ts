import type { z } from "zod";
import { requireUser } from "./auth";
import { getT } from "./i18n";
import type { T } from "./lang";
import { db } from "./supabase/server";
import type { Role } from "./types";

export type Result = { ok?: string; error?: string };

/** Context for a server action: checks the role, then hands over client and translator. */
export async function ctx(...roles: Role[]) {
  const user = await requireUser(...roles);
  const { t, lang } = await getT();
  return { user, t, lang, supabase: await db() };
}

export const invalid = (t: T, issues?: z.ZodError): Result => {
  const field = issues?.issues[0]?.message;
  return { error: field && MSG[field] ? t(...MSG[field]) : t("Hãy kiểm tra lại các ô đã nhập.", "Check the values you entered.") };
};

const MSG: Record<string, [string, string]> = {
  https: ["Liên kết phải bắt đầu bằng https://", "Links must start with https://"],
  required: ["Hãy điền đủ các ô bắt buộc.", "Fill in all required fields."],
  dates: ["Thời điểm đóng phải sau thời điểm mở.", "The closing time must be after the opening time."],
  password: ["Mật khẩu cần ít nhất 8 ký tự.", "The password needs at least 8 characters."],
};

/** Unwraps a Supabase result in pages, so a failed query never looks like an empty list. */
export function must<D>(r: { data: D; error: { message: string } | null }): NonNullable<D> {
  if (r.error || r.data === null) throw new Error(r.error?.message ?? "No data");
  return r.data as NonNullable<D>;
}
