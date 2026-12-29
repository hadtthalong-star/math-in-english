// scripts/import.ts as a teacher runs it, against the LOCAL Supabase stack.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { makeDocx } from "./make-docx";

const sql = (q: string) => execFileSync("psql", ["postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const run = Date.now().toString(36);
const email = `script.${run}@example.com`;
const dir = mkdtempSync(join(tmpdir(), "import-"));
const start = (...args: string[]) => new Promise<{ code: number; out: string }>((done) => {
  const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SITE_URL: "https://lms.example", IMPORT_EMAIL: email, IMPORT_PASSWORD: "password-123", ANTHROPIC_API_KEY: "" };
  execFile(process.execPath, ["--import", "tsx", "scripts/import.ts", dir, ...args], { env }, (error, stdout, stderr) => done({ code: Number(error?.code ?? 0), out: stdout + stderr }));
});
const count = () => sql(`select count(distinct m.id) || '/' || count(s.id) || '/' || coalesce(max(m.grade), 0) from material_sources m join profiles p on p.id = m.uploaded_by left join material_sections s on s.source_id = m.id where p.email = '${email}'`);

beforeAll(async () => {
  const c = createClient("http://127.0.0.1:54321", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  expect((await c.auth.signUp({ email, password: "password-123", options: { data: { full_name: "Script", grade: 6 } } })).error).toBeNull();
  mkdirSync(join(dir, "Khối 7"));
  writeFileSync(join(dir, "Khối 7", "a.docx"), makeDocx(run, 7));
  writeFileSync(join(dir, "copy.docx"), makeDocx(run, 7));
  writeFileSync(join(dir, "~$a.docx"), "lock");
});
afterAll(() => {
  sql(`delete from material_sources where uploaded_by = (select id from profiles where email = '${email}')`);
  rmSync(dir, { recursive: true });
});

it("checks files without an account or a database", async () => {
  const { code, out } = await start("--check");
  expect(out).toContain("1 tệp đã kiểm tra");
  expect(code).toBe(0);
  expect(count()).toBe("0/0/0");
});
it("refuses a student", async () => {
  const { code, out } = await start();
  expect(out).toContain("Chỉ tài khoản giáo viên");
  expect(code).toBe(1);
});
it("imports once per content, keeps going after a bad file and writes the lesson files", async () => {
  sql(`update profiles set role = 'teacher' where email = '${email}'`);
  writeFileSync(join(dir, "bad.docx"), "not a Word file");
  const first = await start();
  expect(first.out).toContain("Xong: 1 tệp mới, 1 tệp bỏ qua, 1 tệp lỗi: bad.docx.");
  expect(first.out).toContain("Chương 1, Bài 1");
  expect(first.code).toBe(1);
  const before = count();
  expect(before).toMatch(/^2\/\d+\/7$/);
  const folder = join(dir, "normalized", readdirSync(join(dir, "normalized"))[0]);
  expect(JSON.parse(readFileSync(join(folder, "ch01-l01.json"), "utf8")).exercises[0].answer).toBe("The first.");
  expect(readFileSync(join(dir, "reports", readdirSync(join(dir, "reports"))[0]), "utf8")).toContain("https://lms.example/teacher/materials/");

  rmSync(join(dir, "bad.docx"));
  // A teacher's correction reaches the lesson files, although the source is not read again.
  sql(`update material_sections set fixes = '{"0": "x"}', status = 'approved' where kind = 'vocabulary' and source_id in (select m.id from material_sources m join profiles p on p.id = m.uploaded_by where p.email = '${email}')`);
  const second = await start();
  expect(second).toMatchObject({ code: 0, out: expect.stringContaining("Xong: 0 tệp mới, 2 tệp bỏ qua, 0 tệp lỗi.") });
  expect(readFileSync(join(folder, "ch01-l01.json"), "utf8")).toContain('"approved"');
  expect(count()).toBe(before);
  // Reviewed work is never thrown away.
  expect((await start("--redo")).out).toMatch(/LỖI: .*duyệt/);
  expect(count()).toBe(before);
  expect(existsSync(folder)).toBe(true);
}, 30_000);
