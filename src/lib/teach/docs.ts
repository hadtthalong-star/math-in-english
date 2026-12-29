import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ctx, Result } from "../action";
import { errorText } from "../errors";
import { lessonKey, nameOf, placeOf, sections } from "./bank";

export type C = Awaited<ReturnType<typeof ctx>>;
/** Saves a new copy of the teacher and opens it. */
export async function addDoc({ supabase, t }: C, row: { kind: string; title: string; grade: number; content: object; section_id?: string; copied?: boolean; source_label?: string; ai?: boolean; spec?: object }): Promise<Result> {
  const { data, error } = await supabase.from("teacher_docs").insert({ ...row, title: row.title.slice(0, 300), source_label: (row.source_label ?? "").slice(0, 500) }).select("id").single();
  if (error) return { error: errorText(error, t) };
  revalidatePath("/teacher/docs");
  redirect(`/teacher/docs/${data.id}`);
}

/** Original material of one lesson. `approved` leaves out what nobody has reviewed. */
export async function lessonFor(c: Pick<C, "supabase" | "t">, key: string, approved = false) {
  const grade = Number(key.split(".")[0]);
  if (!(grade >= 6 && grade <= 9)) return null;
  const list = (await sections(c.supabase, ["objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet"], grade)).filter((s) => lessonKey(s) === key && (!approved || s.status === "approved"));
  return list.length ? { grade, title: list[0].lesson_title || nameOf(list[0]), label: placeOf(list[0], c.t), list } : null;
}

