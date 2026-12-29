import Link from "next/link";
import { QuestionFilter } from "@/components/bank-filter";
import { MathInline } from "@/components/math-text";
import { shortPrompt } from "@/components/prompt";
import { Badge, Empty, Page, pickGrade } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { title } from "@/lib/lang";
import { db } from "@/lib/supabase/server";
import { scopes, searchQuestions, type Filter } from "@/lib/teach/test-bank";
import { SKILL_SHORT, SKILLS, typeName } from "@/lib/tests";
import type { QuestionType, Skill } from "@/lib/types";

const TYPES: QuestionType[] = ["mcq", "truefalse", "numeric", "text", "open"];

export default async function QuestionBank({ searchParams }: PageProps<"/teacher/questions">) {
  const user = await requireUser("teacher", "admin");
  const { t, lang } = await getT();
  const query = await searchParams;
  const supabase = await db();
  const scope = await scopes(supabase, lang);
  const grade = pickGrade(query.grade, null);
  const topic = scope.topics.find((x) => x.id === query.topic && x.grade === grade)?.id ?? "";
  const f: Filter = {
    grade, topic, lesson: scope.lessons.find((x) => x.id === query.lesson && x.topic === topic)?.id ?? "",
    skill: SKILLS.includes(query.skill as Skill) ? String(query.skill) : "", type: TYPES.includes(query.type as QuestionType) ? String(query.type) : "", q: String(query.q ?? "").slice(0, 200),
  };
  const { rows, total } = await searchQuestions(supabase, f, 200);
  return (
    <Page title={t("Ngân hàng câu hỏi", "Question bank")} intro={t("Mọi giáo viên đều dùng được; chỉ người soạn và quản trị viên sửa được.", "Every teacher can use these; only the author and administrators can edit them.")}
      action={<span className="flex flex-wrap gap-2"><Link className="btn btn-line" href={`/teacher/questions/source?${new URLSearchParams({ grade: String(grade), ...(f.topic && { topic: f.topic }), ...(f.lesson && { lesson: f.lesson }) })}`}>{t("Lấy từ học liệu gốc", "Take from the originals")}</Link><Link className="btn btn-gold" href="/teacher/questions/new">{t("Thêm câu hỏi", "Add a question")}</Link></span>}>
      <QuestionFilter key={JSON.stringify(f)} scope={scope} value={f} />
      <p className="mb-3 text-sm text-navy-soft">{total > rows.length ? t(`Hiện ${rows.length} câu mới nhất trong ${total} câu. Hãy lọc hẹp hơn.`, `Showing the newest ${rows.length} of ${total}. Narrow the filters.`) : t(`${total} câu`, `${total} questions`)}</p>
      {rows.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line bg-white">
          {rows.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-60 flex-1">
                <p lang="en" className="wrap-anywhere"><MathInline text={shortPrompt(q.prompt_en)} /></p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-navy-soft"><Badge tone="gold">{SKILL_SHORT[q.skill]}</Badge><Badge>{typeName(q.type, t)}</Badge>{q.practice && <Badge>{t("Luyện tập", "Practice")}</Badge>}<Badge>{t("Mức", "Level")} {q.difficulty}</Badge>{q.source_label ? `${t("Bản gốc", "Original")}: ${q.source_label}` : title(q.topic, lang)}</p>
              </div>
              {(q.created_by === user.id || user.role === "admin") && <Link className="btn btn-line btn-sm" href={`/teacher/questions/${q.id}`}>{t("Sửa", "Edit")}</Link>}
            </li>
          ))}
        </ul>
      ) : <Empty>{t("Không có câu hỏi phù hợp.", "No matching questions.")}</Empty>}
    </Page>
  );
}
