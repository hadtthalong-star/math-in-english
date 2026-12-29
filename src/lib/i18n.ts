import { cookies } from "next/headers";
import { makeT, type Lang } from "./lang";

/** Server side: `const { t, lang } = await getT()`, then `t("Bài học", "Lessons")`. */
export async function getT() {
  const lang: Lang = (await cookies()).get("lang")?.value === "en" ? "en" : "vi";
  return { lang, t: makeT(lang) };
}
