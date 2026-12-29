import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./supabase/server";
import type { Profile, Role } from "./types";

export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await db();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, grade, active")
    .eq("id", data.claims.sub)
    .maybeSingle();
  if (error) throw error;
  return profile;
});

export const homeOf = (role: Role) =>
  role === "admin" ? "/admin" : role === "teacher" ? "/teacher" : "/student";

/** Signed-in, unlocked user with one of the given roles; redirects otherwise. */
export async function requireUser(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.active) redirect("/locked");
  if (roles.length && !roles.includes(profile.role)) redirect(homeOf(profile.role));
  return profile;
}
