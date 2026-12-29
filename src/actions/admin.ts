"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ctx, invalid, type Result } from "@/lib/action";
import { errorText } from "@/lib/errors";

const userSchema = z.object({
  id: z.uuid(),
  full_name: z.string().trim().min(1, "required").max(120),
  role: z.enum(["student", "teacher", "admin"]),
  grade: z.enum(["", "6", "7", "8", "9"]).transform((g) => (g ? Number(g) : null)),
  active: z.literal("on").optional().transform(Boolean),
});

export async function updateUser(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("admin");
  const parsed = userSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const u = parsed.data;
  const { error } = await supabase.rpc("admin_update_user", {
    p_user: u.id, p_name: u.full_name, p_role: u.role, p_grade: u.grade, p_active: u.active,
  });
  if (error) return { error: errorText(error, t) };
  revalidatePath("/admin", "layout");
  return { ok: t("Đã lưu.", "Saved.") };
}

const topicSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  grade: z.coerce.number().int().min(6).max(9),
  title_en: z.string().trim().min(1, "required").max(200),
  title_vi: z.string().trim().min(1, "required").max(200),
  position: z.coerce.number().int().min(0).max(999),
});

export async function saveTopic(data: FormData): Promise<Result> {
  const { supabase, t } = await ctx("admin");
  const parsed = topicSchema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return invalid(t, parsed.error);
  const { id, ...row } = parsed.data;
  const { error } = id
    ? await supabase.from("topics").update(row).eq("id", id)
    : await supabase.from("topics").insert(row);
  if (error) return { error: errorText(error, t) };
  revalidatePath("/admin/topics");
  return { ok: t("Đã lưu.", "Saved.") };
}

export async function deleteTopic(id: string): Promise<Result> {
  const { supabase, t } = await ctx("admin");
  const { error } = await supabase.from("topics").delete().eq("id", id);
  if (error) return { error: errorText(error, t) };
  revalidatePath("/admin/topics");
  return {};
}
