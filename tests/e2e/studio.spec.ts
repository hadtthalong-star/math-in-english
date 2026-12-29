import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { readDocx } from "../../src/lib/import/docx";
import { blockText } from "../../src/lib/import/text";
import { register, sql, uid } from "./helpers";

let n = 0;
const p = (s: string) => ({ k: "p", at: String(++n), runs: [{ t: "x", s }] });
const table = (rows: string[][]) => ({ k: "t", at: String(++n), rows: rows.map((r) => r.map((c) => ({ blocks: [p(c)] }))) });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAPklEQVRIie3VQQ0AMAwCwAnABY7wL2Yytscl/TdpKHfSPZljcZ06wjXvVAUSlTlIFIvDYrEYLA6LxWK+YvEC5QBcz50IRlgAAAAASUVORK5CYII=", "base64");

test("worksheet from approved exercises: pick, edit, draw, approve, export, set", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, email, errors: e1 }, { page: hs, email: student, errors: e2 }] = await Promise.all([register(browser, `Thầy ${tag}`, "teacher"), register(browser, `Bình ${tag}`)]);
  const src = sql(`insert into material_sources (file_name, title, grade, sha256, size_bytes, kind, uploaded_by, status, rights) select '${tag}', '${tag}', 9, '${randomBytes(32).toString("hex")}', 1, 'docx', id, 'ready', 'permitted' from profiles where email='${email}' returning id`);
  const add = (kind: string, blocks: object[], pos: number, status = "approved", lesson = 78) => sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, lesson_title, title, at_from, at_to, blocks, status, published) values ('${src}', ${pos}, 9, '${kind}', 41, ${lesson}, 'Tangents ${tag}', '', '1', '2', $j$${JSON.stringify(blocks)}$j$, '${status}', ${status === "approved" && kind !== "answer_key"}) returning id`);
  const sheet = add("worksheet", [p("Exercise 1. Calculate 2 + 3."), p("Exercise 2. Calculate 10 - 4."), p("Exercise 3. A long story about a boy who walks to school each day and then walks home again with his friends while they count the trees along the road.")], 1);
  const key = add("answer_key", [table([["Lesson", "Answers"], [`Lesson 78. Tangents ${tag}`, "Ex 1: 5. Ex 2: 6."]])], 2);
  sql(`insert into material_links values ('${sheet}', '${key}', (select blocks->0->'rows'->1->0->'blocks'->0->>'at' from material_sections where id='${key}'))`);
  add("worksheet", [p("Exercise 1. UNREVIEWED")], 3, "pending", 79);
  const cls = sql(`insert into classes (name, grade, school_year, teacher_id, join_code) select '9S ${tag}', 9, '2026-2027', id, '${tag.slice(-6).toUpperCase()}' from profiles where email='${email}' returning id`);
  sql(`insert into enrollments (class_id, student_id) select '${cls}', id from profiles where email='${student}'`);

  try {
    await gv.goto("/teacher/worksheets?grade=9");
    await gv.waitForLoadState("networkidle");
    await gv.getByRole("combobox", { name: "Chương", exact: true }).selectOption("41");
    // A lesson nobody has approved offers nothing.
    await gv.getByRole("combobox", { name: "Bài", exact: true }).selectOption({ label: `Bài 79. Tangents ${tag} (chưa có học liệu duyệt)` });
    await expect(gv.getByText("Bài này chưa có học liệu nào được duyệt")).toBeVisible();
    await expect(gv.getByText("UNREVIEWED")).toHaveCount(0);
    await gv.getByRole("combobox", { name: "Bài", exact: true }).selectOption({ label: `Bài 78. Tangents ${tag}` });
    await expect(gv.getByText("Đã chọn 0/3")).toBeVisible();
    await gv.getByLabel("Paragraph: đoạn văn").uncheck();
    await expect(gv.getByText("A long story")).toBeHidden();
    await gv.getByRole("button", { name: "Chọn nhanh 2 bài đầu" }).click();
    await gv.getByRole("combobox", { name: "Loại phiếu" }).selectOption("homework");
    await gv.getByRole("combobox", { name: "Ngôn ngữ", exact: true }).selectOption("bilingual");
    // AI modes say why they cannot run.
    await gv.getByRole("radio", { name: /^AI tạo bài tương tự/ }).check();
    await expect(gv.getByText("AI chưa bật trên máy chủ")).toBeVisible();
    await gv.getByRole("radio", { name: /^Chọn bài từ phiếu gốc/ }).check();
    await gv.getByRole("button", { name: "Tạo phiếu từ 2 bài đã chọn" }).click();
    await expect(gv).toHaveURL(/\/teacher\/docs\//);
    const doc = gv.url();
    await expect(gv.getByText("Học liệu gốc: Exercise 1")).toBeVisible();
    await expect(gv.getByLabel(/^Đáp số/).first()).toHaveValue("5");

    // Edit: Vietnamese, a formula, a drawing, a picture
    const cards = gv.getByRole("listitem").filter({ has: gv.getByRole("heading", { name: /^Câu \d/ }) });
    await cards.nth(0).getByRole("textbox", { name: "Tiếng Việt", exact: true }).fill("Tính 2 + 3.");
    await cards.nth(1).getByRole("textbox", { name: "Tiếng Việt", exact: true }).fill("Tính 10 - 4.");
    await cards.nth(0).getByLabel("Đề bài (tiếng Anh)").press("End");
    await cards.nth(0).getByText("Thêm công thức").click();
    await cards.nth(0).getByRole("button", { name: "Chèn \\frac{a}{b}" }).click();
    await expect(cards.nth(0).getByLabel("Đề bài (tiếng Anh)")).toHaveValue("Calculate 2 + 3.$\\frac{a}{b}$");
    await cards.nth(0).getByRole("button", { name: "Vẽ hình" }).click();
    const paper = gv.getByRole("dialog", { name: "Vẽ hình" });
    await paper.getByRole("button", { name: "Đa giác" }).click();
    const area = (await paper.getByRole("img").boundingBox())!;
    for (const [x, y] of [[0.2, 0.8], [0.8, 0.8], [0.5, 0.2], [0.2, 0.8]]) await gv.mouse.click(area.x + area.width * x, area.y + area.height * y);
    await paper.getByRole("button", { name: "Điểm", exact: true }).click();
    await paper.getByLabel(/^Nhãn/).fill("A");
    await gv.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.2);
    await expect(paper.getByRole("img", { name: "Bản vẽ có 2 nét" })).toBeVisible();
    await paper.getByRole("button", { name: "Đưa hình vào câu hỏi" }).click();
    await expect(cards.nth(0).getByRole("button", { name: "Sửa hình vẽ" })).toBeVisible();
    await cards.nth(1).locator('input[type="file"]').setInputFiles({ name: "a.png", mimeType: "image/png", buffer: PNG });
    await expect(cards.nth(1).getByLabel("Cỡ hình 1")).toBeVisible();
    await gv.getByRole("button", { name: "Lưu bản của tôi" }).click();
    await expect(gv.getByText("Đã lưu bản của tôi")).toBeVisible();
    await expect(gv.getByText("Đã sửa", { exact: true })).toHaveCount(2);

    // Not approved: a draft on paper, and not for the class
    await gv.goto(`/teacher/assign?doc=${doc.split("/").pop()}`);
    await expect(gv.getByText("Phiếu này chưa được duyệt")).toBeVisible();
    await gv.goto(`${doc}/print`);
    await expect(gv.getByText("DRAFT")).toBeVisible();
    await gv.goto(doc);
    await gv.getByRole("button", { name: "Lưu và duyệt" }).click();
    await expect(gv.getByText("Đã duyệt lúc")).toBeVisible();

    const word = async (name: string) => {
      const [file] = await Promise.all([gv.waitForEvent("download"), gv.getByRole("region", { name }).getByRole("link", { name: "Tải Word" }).click()]);
      const d = readDocx(readFileSync(await file.path()));
      return { name: file.suggestedFilename(), pictures: d.media.size, text: d.blocks.map((b) => blockText(b)).join("\n") };
    };
    const forStudents = await word("Bản học sinh"), answers = await word("Answer Key");
    expect(forStudents.pictures).toBe(2);
    expect(forStudents.text).toContain("Calculate 2 + 3.$\\frac{a}{b}$");
    expect(forStudents.text).toContain("Tính 10 - 4.");
    expect(forStudents.text).not.toMatch(/DRAFT|Original material/);
    expect(answers.name).toContain("Answer key");
    expect(answers.text).toContain("Original material, Exercise 1, edited by the teacher");
    await gv.goto(`${doc}/print?key=1`);
    await expect(gv.getByRole("heading", { name: /Answer key$/ })).toBeVisible();

    await gv.goto(doc);
    await gv.getByRole("link", { name: "Giao cho lớp" }).click();
    await gv.locator('select[name="class_id"]').selectOption(cls);
    await gv.getByRole("button", { name: "Giao nhiệm vụ" }).click();
    await expect(gv).toHaveURL(/\/teacher\/tasks\//);
    await hs.goto("/tasks");
    await hs.getByRole("link", { name: "Làm bài" }).click();
    await expect(hs.getByText("Tính 2 + 3.")).toBeVisible();
    await expect(hs.locator("main img")).toHaveCount(2);
    for (const i of [0, 1]) expect(await hs.locator("main img").nth(i).evaluate(async (x: HTMLImageElement) => { x.loading = "eager"; await x.decode(); return x.naturalWidth; })).toBeGreaterThan(0);
    await hs.goto(`${doc}/docx?key=1`);
    await expect(hs).toHaveURL(/\/student$/);
    expect([...e1, ...e2]).toEqual([]);
  } finally {
    sql(`delete from material_sources where id='${src}'`);
  }
});
