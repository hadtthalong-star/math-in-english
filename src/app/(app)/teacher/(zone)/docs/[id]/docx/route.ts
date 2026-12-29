import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { sheetDocx } from "@/lib/teach/docx";
import { imagePaths } from "@/lib/teach/plan";
import type { SheetContent } from "@/lib/teach/schema";
import { SHEETS, type StoredSpec } from "@/lib/teach/studio";
import { mediaOf } from "@/lib/teach/studio-load";

/** Word file for students, or the separate answer key with ?key=1. */
export async function GET(request: NextRequest, { params }: RouteContext<"/teacher/docs/[id]/docx">) {
  await requireUser("teacher", "admin");
  const { id } = await params;
  const key = request.nextUrl.searchParams.get("key") === "1";
  const supabase = await db();
  const { data: d } = await supabase.from("teacher_docs").select("title, grade, content, spec, approved_at").eq("id", id).eq("kind", "worksheet").maybeSingle();
  if (!d) return new Response("Not found", { status: 404 });
  const content = d.content as SheetContent, spec = d.spec as StoredSpec;
  const shown = key ? content.questions.map((q) => [q.answer, q.explanation, q.options]) : [content.intro, content.questions.map((q) => [q.prompt, q.options])];
  const file = sheetDocx({ title: d.title, grade: d.grade, sheet: spec.sheet ? SHEETS[spec.sheet][1] : "", intro: content.intro, questions: content.questions, both: content.lang === "bilingual", key, draft: !d.approved_at, media: await mediaOf(supabase, imagePaths(shown)) });
  const name = `${d.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 100)}${key ? " - Answer key" : ""}.docx`;
  return new Response(file as BodyInit, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Content-Disposition": `attachment; filename="worksheet.docx"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()]/g, escape)}`, "Cache-Control": "private, no-store",
  } });
}
