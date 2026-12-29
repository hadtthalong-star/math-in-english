import { notFound } from "next/navigation";
import { ProgressReport } from "@/components/progress-report";
import { Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";

export default async function StudentRecord({ params }: PageProps<"/teacher/students/[id]">) {
  await requireUser("teacher", "admin");
  const { t } = await getT();
  const { id } = await params;
  // RLS returns no row for students outside this teacher's classes.
  const { data } = await (await db()).from("profiles").select("full_name, email, grade").eq("id", id).eq("role", "student").maybeSingle();
  if (!data) notFound();
  return (
    <Page title={data.full_name || data.email} intro={`${data.email}${data.grade ? `, ${t("lớp", "Grade")} ${data.grade}` : ""}`}>
      <ProgressReport studentId={id} staff />
    </Page>
  );
}
