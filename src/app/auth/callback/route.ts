import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";

/** Lands here from confirmation and password reset emails. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const { error } = code ? await (await db()).auth.exchangeCodeForSession(code) : { error: true };
  if (error) redirect("/login?error=link");
  redirect(request.nextUrl.searchParams.get("next") === "/reset" ? "/reset" : "/student");
}
