import Link from "next/link";
import { updateUser } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { Check } from "@/components/form-bits";
import { Empty, Field, Page } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import { GRADES, type Profile } from "@/lib/types";

const SIZE = 20;

export default async function Users({ searchParams }: PageProps<"/admin/users">) {
  await requireUser("admin");
  const { t } = await getT();
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const role = ["student", "teacher", "admin"].find((r) => r === query.role) ?? "";
  const page = Math.max(1, Math.min(10000, Math.floor(Number(query.page)) || 1));
  let request = (await db()).from("profiles").select("id, full_name, email, role, grade, active", { count: "exact" }).order("created_at", { ascending: false }).order("id");
  if (role) request = request.eq("role", role);
  if (q) {
    const pattern = `"%${q.replace(/[\\%"]/g, "")}%"`;
    request = request.or(`full_name.ilike.${pattern},email.ilike.${pattern}`);
  }
  const { data, count, error } = await request.range((page - 1) * SIZE, page * SIZE - 1);
  // PGRST103: the page number is past the end.
  if (error && error.code !== "PGRST103") throw error;
  const users = (data ?? []) as Profile[];
  const link = (p: number) => `/admin/users?${new URLSearchParams({ q, role, page: String(p) })}`;
  const roles = { student: t("Học sinh", "Student"), teacher: t("Giáo viên", "Teacher"), admin: t("Quản trị viên", "Administrator") };
  return (
    <Page title={t("Người dùng", "Users")} intro={t("Người mới tự đăng ký với vai trò học sinh. Cấp quyền giáo viên tại đây.", "New people register as students. Give teachers their access here.")}>
      <form className="mb-6 flex flex-wrap gap-2" role="search">
        <input className="field w-auto min-w-56 flex-1" type="search" name="q" defaultValue={q} placeholder={t("Tên hoặc email", "Name or email")} aria-label={t("Tên hoặc email", "Name or email")} />
        <select className="field w-auto" name="role" defaultValue={role} aria-label={t("Vai trò", "Role")}>
          <option value="">{t("Mọi vai trò", "All roles")}</option>
          {Object.entries(roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn">{t("Tìm", "Search")}</button>
      </form>
      {users.length ? (
        <ul className="space-y-3">
          {users.map((u) => (
            <li key={u.id} className="card py-4">
              <ActionForm key={JSON.stringify(u)} action={updateUser} submit={t("Lưu", "Save")} buttonClass="btn btn-line" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.2fr_1fr_auto_auto]">
                <input type="hidden" name="id" value={u.id} />
                <Field label={u.email}><input className="field" name="full_name" required maxLength={120} defaultValue={u.full_name} aria-label={`${t("Họ và tên", "Full name")}: ${u.email}`} /></Field>
                <Field label={t("Vai trò", "Role")}><select className="field" name="role" defaultValue={u.role}>{Object.entries(roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label={t("Lớp", "Grade")}><select className="field" name="grade" defaultValue={u.grade ?? ""}><option value="">–</option>{GRADES.map((g) => <option key={g} value={g}>{g}</option>)}</select></Field>
                <Check name="active" label={t("Cho phép vào", "Can sign in")} checked={u.active} />
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : <Empty>{t("Không tìm thấy người dùng nào.", "No users found.")}</Empty>}
      <div className="mt-6 flex items-center justify-between gap-4 text-sm">
        {page > 1 ? <Link className="link" href={link(page - 1)}>{t("Trang trước", "Previous")}</Link> : <span />}
        <span>{t(`${count ?? 0} người dùng`, `${count ?? 0} users`)}</span>
        {(count ?? 0) > page * SIZE ? <Link className="link" href={link(page + 1)}>{t("Trang sau", "Next")}</Link> : <span />}
      </div>
    </Page>
  );
}
