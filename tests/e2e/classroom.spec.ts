import { expect, test } from "@playwright/test";
import { register, uid } from "./helpers";

test("teacher sets work, student does it, teacher grades it", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, errors: e1 }, { page: hs, errors: e2 }] = await Promise.all([
    register(browser, `Cô Lan ${tag}`, "teacher"),
    register(browser, `Minh ${tag}`),
  ]);

  // Class and join code
  await gv.getByLabel("Tên lớp").fill(`9A ${tag}`);
  await gv.locator('select[name="grade"]').selectOption("9");
  await gv.getByRole("button", { name: "Tạo lớp" }).click();
  await expect(gv.getByRole("heading", { name: `9A ${tag}` })).toBeVisible();
  const code = await gv.locator("main p strong").first().innerText();
  await hs.getByLabel("Mã lớp do giáo viên cung cấp").fill("WRONG1");
  await hs.getByRole("button", { name: "Vào lớp" }).click();
  await expect(hs.getByText("Mã lớp không đúng")).toBeVisible();
  await hs.getByLabel("Mã lớp do giáo viên cung cấp").fill(code.toLowerCase());
  await hs.getByRole("button", { name: "Vào lớp" }).click();
  await expect(hs.getByText(`9A ${tag}`)).toBeVisible();

  // Question with an option removed above the correct one
  await gv.goto("/teacher/questions/new");
  await gv.locator('select[name="topic_id"]').selectOption({ label: "Phương trình bậc hai" });
  await gv.getByLabel("Đề bài tiếng Anh").fill(`What is $2+2$? (${tag})`);
  await expect(gv.locator(".katex").first()).toBeVisible();
  for (const [i, v] of ["3", "x", "4", "5"].entries()) await gv.getByLabel(`Đáp án ${i + 1}`, { exact: true }).fill(v);
  await gv.getByLabel("Đáp án 3 là đúng").check();
  await gv.getByRole("button", { name: "Xóa", exact: true }).nth(1).click();
  await expect(gv.getByLabel("Đáp án 2 là đúng")).toBeChecked();
  await gv.getByRole("button", { name: "Lưu câu hỏi" }).click();
  await expect(gv).toHaveURL(/questions\/[0-9a-f-]{36}$/);

  await gv.goto("/teacher/questions/new");
  await gv.locator('select[name="topic_id"]').selectOption({ label: "Phương trình bậc hai" });
  await gv.getByLabel("Đề bài tiếng Anh").fill(`Square of five (${tag})`);
  await gv.locator('select[name="type"]').selectOption("numeric");
  await gv.locator('input[name="answer"]').fill("25");
  await gv.getByRole("button", { name: "Lưu câu hỏi" }).click();
  await expect(gv).toHaveURL(/questions\/[0-9a-f-]{36}$/);

  // Test with both questions
  await gv.goto("/teacher/tests/new");
  await gv.getByLabel("Tiêu đề tiếng Anh").fill(`Quiz ${tag}`);
  await gv.getByLabel("Tiêu đề tiếng Việt").fill(`Kiểm tra ${tag}`);
  await gv.locator('select[name="grade"]').selectOption("9");
  await gv.getByLabel("Giao cho").selectOption({ label: `9A ${tag}` });
  await gv.getByLabel("Công bố cho học sinh").check();
  await gv.getByRole("button", { name: "Lưu bài kiểm tra" }).click();
  await expect(gv.getByText("Hãy thêm ít nhất một câu hỏi")).toBeVisible();
  await expect(gv.getByLabel("Tiêu đề tiếng Anh")).toHaveValue(`Quiz ${tag}`); // input survives an error
  const bank = gv.getByRole("group", { name: "Ngân hàng câu hỏi" });
  await expect(bank.getByRole("combobox", { name: "Lớp", exact: true })).toHaveValue("9"); // follows the test's grade
  for (const term of ["What is $2+2$? (" + tag, "Square of five (" + tag]) {
    await bank.getByLabel("Tìm câu hỏi").fill(term);
    await expect(bank.getByRole("button", { name: "Thêm", exact: true })).toHaveCount(1);
    await bank.getByRole("button", { name: "Thêm", exact: true }).click();
  }
  await gv.getByRole("button", { name: "Lưu bài kiểm tra" }).click();
  await expect(gv).toHaveURL(/tests\/[0-9a-f-]{36}$/);
  const testUrl = gv.url();

  // Student takes it, reloads midway, submits
  await hs.goto("/tests");
  await hs.locator("li").filter({ hasText: `Kiểm tra ${tag}` }).getByRole("link", { name: "Mở bài" }).click();
  await hs.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(hs).toHaveURL(/tests\/attempt\//);
  await hs.getByRole("radio").nth(1).check();
  await expect(hs.getByText("Đã lưu")).toBeVisible();
  await hs.reload();
  await expect(hs.getByRole("radio").nth(1)).toBeChecked();
  await hs.getByLabel("Đáp số").fill("25");
  await hs.getByRole("button", { name: "Nộp bài" }).click(); // straight after typing: must not lose it
  await expect(hs.getByText("10/10")).toBeVisible();
  await expect(hs.getByText("Đáp án", { exact: true })).toHaveCount(2);

  await gv.goto(testUrl);
  await expect(gv.getByRole("link", { name: `Minh ${tag}` })).toBeVisible();
  await expect(gv.getByText("1/1")).toHaveCount(2);
  await gv.getByRole("link", { name: `Minh ${tag}` }).click();
  await expect(gv.getByText("10/10")).toBeVisible();

  // Project with a file
  await gv.goto("/teacher/projects/new");
  await gv.getByLabel("Tiêu đề tiếng Anh").fill(`Project ${tag}`);
  await gv.getByLabel("Tiêu đề tiếng Việt").fill(`Dự án ${tag}`);
  await gv.locator('select[name="grade"]').selectOption("9");
  await gv.getByLabel("Giao cho").selectOption({ label: `9A ${tag}` });
  await gv.getByLabel("Công bố cho học sinh").check();
  await gv.getByRole("button", { name: "Lưu dự án" }).click();
  await expect(gv).toHaveURL(/projects\/[0-9a-f-]{36}$/);
  await hs.goto("/projects");
  await hs.locator("li").filter({ hasText: `Dự án ${tag}` }).getByRole("link", { name: "Mở dự án" }).click();
  await hs.getByRole("button", { name: "Nộp bài" }).click();
  await expect(hs.getByText("Hãy viết nội dung, dán liên kết hoặc đính kèm tệp.")).toBeVisible();
  await hs.getByLabel("Bài viết").fill("My tree is 12 m tall.");
  await hs.getByLabel(/Tệp đính kèm/).setInputFiles({ name: "report.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
  await expect(hs.getByText("report.pdf")).toBeVisible();
  await hs.getByRole("button", { name: "Nộp bài" }).click();
  await expect(hs.getByText("Đã nộp lúc")).toBeVisible();

  await gv.goto("/teacher");
  await gv.locator("li").filter({ hasText: `Dự án ${tag}` }).getByRole("link", { name: "Chấm" }).click();
  await expect(gv.getByText("My tree is 12 m tall.")).toBeVisible();
  const file = await gv.request.get((await gv.getByRole("link", { name: "Mở tệp report.pdf" }).getAttribute("href"))!);
  expect(await file.text()).toBe("%PDF-1.4 test");
  for (const [i, v] of ["4", "2.5", "3"].entries()) await gv.locator('input[name="score"]').nth(i).fill(v);
  await gv.getByLabel("Nhận xét").fill("Well done!");
  await gv.getByRole("button", { name: "Lưu điểm" }).click();
  await expect(gv.getByText("Đã chấm 9.5/10")).toBeVisible();
  await hs.reload();
  await expect(hs.getByText("Kết quả: 9.5/10")).toBeVisible();
  await expect(hs.getByText("Well done!")).toBeVisible();

  // The same record, seen by the student and the teacher, but no other teacher
  await hs.goto("/progress");
  await expect(hs.getByRole("cell", { name: "9.5/10" })).toBeVisible();
  await gv.goto("/teacher");
  await gv.getByRole("link", { name: `9A ${tag}` }).click();
  await expect(gv).toHaveURL(/\/teacher\/classes\//);
  await gv.getByRole("link", { name: `Minh ${tag}` }).click();
  await expect(gv.getByRole("heading", { name: `Minh ${tag}` })).toBeVisible();
  await expect(gv.getByRole("cell", { name: "9.5/10" })).toBeVisible();
  const { page: gv2 } = await register(browser, "Thầy Khác", "teacher");
  expect((await gv2.goto(gv.url()))!.status()).toBe(404);

  // A new class code replaces the old one
  await gv.goBack();
  gv.on("dialog", (d) => d.accept());
  await gv.getByRole("button", { name: "Đổi mã lớp" }).click();
  await expect(gv.getByText("Đã đổi mã.")).toBeVisible();
  await expect(gv.locator("main p strong").first()).not.toHaveText(code);
  expect([...e1, ...e2]).toEqual([]);
});
