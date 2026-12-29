"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

export async function setLang(lang: "vi" | "en") {
  (await cookies()).set("lang", lang === "en" ? "en" : "vi", { maxAge: 31536000, sameSite: "lax", path: "/" });
  revalidatePath("/", "layout");
}
