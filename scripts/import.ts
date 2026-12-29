// Imports every DOCX and PDF under resources/ into Supabase, once per file content. See README, "Nhập hàng loạt".
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, join, relative } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import katex from "katex";
import { errorText } from "../src/lib/errors";
import { classify } from "../src/lib/import/classify";
import { readDocx } from "../src/lib/import/docx";
import { normalized, report, type Imported, type StoredFlag, type StoredSection } from "../src/lib/import/export";
import { wordOfPdf } from "../src/lib/import/corrections";
import { advance, filePath, pdfPath, type Source } from "../src/lib/import/store";

const TYPES: Record<string, string> = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf" };
const MAX = 50 * 1024 * 1024;
const args = process.argv.slice(2);
const known = ["--check", "--redo"];
const dir = args.find((a) => !a.startsWith("--")) ?? "resources";
const check = args.includes("--check");
const redo = args.includes("--redo");
const vi = (text: string) => text;
class Problem extends Error {}
const must = <D>(r: { data: D; error: { message: string; code?: string } | null }): NonNullable<D> => {
  if (r.error) throw new Problem(errorText(r.error, vi));
  return r.data as NonNullable<D>;
};

async function ask(label: string, hidden = false): Promise<string> {
  if (!process.stdin.isTTY) throw new Problem("Chưa có tài khoản. Đặt IMPORT_EMAIL và IMPORT_PASSWORD, hoặc chạy trong cửa sổ dòng lệnh để nhập tay.");
  let mute = false;
  const output = new Writable({ write: (chunk, _, done) => { if (!mute) process.stdout.write(chunk); done(); } });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const answer = rl.question(label);
  mute = hidden;
  const text = await answer;
  rl.close();
  if (hidden) process.stdout.write("\n");
  return text;
}

async function signIn(): Promise<{ db: SupabaseClient; user: string; admin: boolean }> {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (!url || !key) throw new Problem("Chưa có NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY trong .env.local.");
  console.log(`Máy chủ: ${new URL(url).host}`);
  const db = createClient(url, key, { auth: { persistSession: false } });
  const email = process.env.IMPORT_EMAIL ?? (await ask("Email giáo viên: "));
  const password = process.env.IMPORT_PASSWORD ?? (await ask("Mật khẩu: ", true));
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw new Problem(error.code === "invalid_credentials" ? "Email hoặc mật khẩu không đúng." : `Không đăng nhập được: ${error.message}`);
  const { data: me } = await db.from("profiles").select("role").eq("id", data.user.id).single();
  if (me?.role !== "teacher" && me?.role !== "admin") throw new Problem("Chỉ tài khoản giáo viên hoặc quản trị viên được nhập học liệu.");
  return { db, user: data.user.id, admin: me.role === "admin" };
}

/** Everything the lesson files and the report need, read back from the database: no source file is opened. */
async function load(db: SupabaseClient, source: { id: string; file_name: string; sha256: string; grade: number }): Promise<Imported> {
  const pages = async <R>(table: string, columns: string, step: number): Promise<R[]> => {
    const out: R[] = [];
    for (;;) {
      let q = db.from(table).select(columns).eq("source_id", source.id);
      if (table === "material_flags") q = q.is("resolved_at", null);
      const part = must(await q.order(table === "material_sections" ? "position" : "id").range(out.length, out.length + step - 1)) as R[];
      out.push(...part);
      if (part.length < step) return out;
    }
  };
  const [sections, flags] = await Promise.all([
    pages<StoredSection>("material_sections", "id, kind, grade, chapter_no, chapter_title, lesson_no, lesson_title, title, at_from, at_to, page, blocks, items, fixes, status, published", 50),
    pages<StoredFlag>("material_flags", "id, section_id, code, level, at, detail", 1000),
  ]);
  const links = must(await db.from("material_links").select("worksheet_id, key_id, key_at, worksheet:material_sections!worksheet_id!inner(source_id)").eq("worksheet.source_id", source.id));
  return { file: source.file_name, sha256: source.sha256, grade: source.grade, sections, flags, links };
}

/** The same shape straight from the file, for --check. Nothing is sent anywhere. */
function read(bytes: Uint8Array, name: string, sha256: string, hint: number | null): Imported {
  const out = classify(readDocx(bytes), name);
  const grade = hint ?? out.grade;
  if (!out.sections.length || !grade) throw new Error("NO_STRUCTURE");
  const id = new Map(out.sections.map((s, i) => [s, String(i)]));
  return {
    file: name, sha256, grade,
    sections: out.sections.map((s) => ({ ...s, id: id.get(s)!, grade, fixes: {}, status: "pending", published: false })),
    flags: [...out.flags.map((f) => ({ ...f, section_id: null })), ...out.sections.flatMap((s) => s.flags.map((f) => ({ ...f, section_id: id.get(s)! })))],
    links: out.sections.flatMap((s) => (s.link ? [{ worksheet_id: id.get(s)!, key_id: id.get(s.link.key)!, key_at: s.link.at }] : [])),
  };
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
/** MathML shows in every current browser without extra files. */
const math = (s: string) => s.split(/(\$[^$]+\$)/).map((x) => {
  if (!/^\$[^$]+\$$/.test(x)) return esc(x);
  try { return katex.renderToString(x.slice(1, -1), { output: "mathml", throwOnError: true, strict: "ignore" }); } catch { return `<code>${esc(x)}</code>`; }
}).join("");

async function save(src: Imported, sourceId: string | null) {
  const name = `grade-${src.grade}-${src.sha256.slice(0, 8)}`;
  const folder = join(dir, "normalized", name);
  // This folder only ever holds files written here.
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  await Promise.all([...normalized(src)].map(([file, text]) => writeFile(join(folder, file), text)));
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  const url = (section: string) => (sourceId && site ? `${site.replace(/\/$/, "")}/teacher/materials/${sourceId}/${section}` : null);
  await mkdir(join(dir, "reports"), { recursive: true });
  const target = join(dir, "reports", `${name}.html`);
  await writeFile(target, report(src, math, url, new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })));
  const n = (l: string) => src.flags.filter((f) => f.level === l && f.section_id).length;
  const sheets = src.sections.filter((s) => s.kind === "worksheet").length;
  console.log(`  ${src.sections.length} mục, ${n("error")} lỗi, ${n("warn")} cảnh báo, ${src.links.length}/${sheets} phiếu bài tập đã nối đáp án`);
  console.log(`  Báo cáo: ${target}\n  Dữ liệu chuẩn hóa: ${folder}`);
}

type Login = Awaited<ReturnType<typeof signIn>>;
async function importFile(path: string, seen: Map<string, string>, login: Login | null): Promise<"new" | "skipped"> {
  const name = basename(path).normalize("NFC");
  const kind = extname(name).slice(1).toLowerCase();
  if ((await stat(path)).size > MAX) throw new Problem("Tệp lớn hơn 50 MB. Hãy tách tệp hoặc nén ảnh.");
  const bytes = new Uint8Array(await readFile(path));
  if (!bytes.length) throw new Problem("Tệp trống.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const twin = seen.get(sha256);
  if (twin) { console.log(`  Trùng nội dung với ${twin}, bỏ qua.`); return "skipped"; }
  seen.set(sha256, name);
  const grade = Number(relative(dir, path).normalize("NFC").match(/(?:khối|lớp|grade)[\s_:–-]*([6-9])(?!\d)/i)?.[1]) || null;
  const word = kind === "pdf" ? wordOfPdf(sha256) : undefined;
  if (word && login) {
    const twin = must(await login.db.from("material_sources").select("id, status").eq("sha256", word)).at(0);
    if (twin?.status !== "ready") throw new Problem("Đây là bản PDF của một tệp Word. Hãy đặt tệp Word cùng thư mục rồi chạy lại.");
    const { error } = await login.db.storage.from("materials").upload(pdfPath(twin.id), bytes, { contentType: TYPES.pdf });
    if (error && !/exist|duplicate/i.test(error.message)) throw new Problem(`Không tải tệp lên được: ${error.message}`);
    console.log("  Bản PDF của tệp Word đã nhập: gắn kèm để đối chiếu, không đọc lại bằng AI.");
    return error ? "skipped" : "new";
  }
  if (!login) {
    if (word) { console.log("  Bản PDF của một tệp Word, không cần đọc."); return "skipped"; }
    if (kind === "pdf") throw new Problem("Chế độ --check chỉ đọc DOCX; PDF cần Supabase để lưu các trang đã đọc.");
    await save(read(bytes, name, sha256, grade), null);
    return "new";
  }

  const { db, user, admin } = login;
  const find = async () => must(await db.from("material_sources").select("id, kind, sha256, grade, file_name, status, uploaded_by").eq("sha256", sha256)).at(0);
  let source = await find();
  if (source?.status === "ready" && !redo) {
    console.log("  Đã nhập trước đó, không xử lý lại.");
    await save(await load(db, source), source.id);
    return "skipped";
  }
  if (source && !admin && source.uploaded_by !== user) throw new Problem("Giáo viên khác đang nhập tệp này. Chỉ người đó hoặc quản trị viên làm tiếp được.");
  if (!source) {
    const older = must(await db.from("material_sources").select("id").eq("file_name", name));
    if (older.length) console.log("  Lưu ý: đã có bản khác cùng tên tệp. Bản này được lưu thành tài liệu mới; bản cũ giữ nguyên.");
    const { error } = await db.from("material_sources").insert({ title: name.replace(/\.[^.]+$/, "").slice(0, 200), file_name: name.slice(-200), kind, size_bytes: bytes.length, sha256, grade });
    if (error && error.code !== "23505") throw new Problem(errorText(error, vi));
    source = await find();
    if (!source) throw new Problem("Không lưu được thông tin tệp.");
  }
  const { error } = await db.storage.from("materials").upload(filePath(source), bytes, { contentType: TYPES[kind] });
  if (error && !/exist|duplicate/i.test(error.message)) throw new Problem(`Không tải tệp lên được: ${error.message}`);

  for (let waits = 0; ; ) {
    const step = await advance(db, source as Source, (lesson, done, total) => {
      const [chapter, no] = lesson.split(".").map(Number);
      console.log(`  [${done}/${total}] ${chapter ? `Chương ${chapter}` : "Chưa rõ chương"}${no ? `, Bài ${no}` : ", phần chung"}`);
    });
    if (step.state === "ready") break;
    if (step.state === "reading") { waits = 0; console.log(`  AI Vision đã đọc ${step.done}/${step.total} nhóm trang`); continue; }
    // Another run holds the file; it is released after ten minutes at most.
    if (++waits > 130) throw new Problem("Tệp đang được xử lý ở nơi khác. Hãy chạy lại sau.");
    if (waits === 1) console.log("  Tệp đang được xử lý ở nơi khác, đang chờ…");
    await new Promise((r) => setTimeout(r, 5000));
  }
  await save(await load(db, (await find()) as never), source.id);
  return "new";
}

async function main() {
  const odd = args.find((a) => a.startsWith("--") && !known.includes(a));
  if (odd) throw new Problem(`Không có tùy chọn ${odd}. Dùng: npm run import -- [thư mục] [--check] [--redo]`);
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => { throw new Problem(`Không mở được thư mục ${dir}.`); });
  const files = entries.filter((e) => e.isFile() && /\.(docx|pdf)$/i.test(e.name) && !e.name.startsWith("~$") && !e.name.startsWith(".")).map((e) => join(e.parentPath, e.name))
    // Word files first: their PDF copies are attached to them.
    .sort((a, b) => Number(/pdf$/i.test(a)) - Number(/pdf$/i.test(b)) || (a < b ? -1 : 1));
  if (!files.length) return console.log(`Không có tệp DOCX hoặc PDF nào trong ${dir}.`);
  const login = check ? null : await signIn();
  const seen = new Map<string, string>();
  const count = { new: 0, skipped: 0 };
  const failed: string[] = [];
  for (const path of files) {
    console.log(`\n${relative(dir, path)}`);
    try { count[await importFile(path, seen, login)]++; } catch (error) {
      const text = error instanceof Problem ? error.message : errorText({ message: error instanceof Error ? error.message : String(error) }, vi);
      failed.push(relative(dir, path));
      console.error(`  LỖI: ${text}`);
    }
  }
  await login?.db.auth.signOut({ scope: "local" });
  console.log(`\nXong: ${count.new} tệp ${check ? "đã kiểm tra (chưa lưu lên Supabase)" : "mới"}, ${count.skipped} tệp bỏ qua, ${failed.length} tệp lỗi${failed.length ? `: ${failed.join(", ")}` : ""}.`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Problem ? error.message : error);
  process.exitCode = 1;
});
