import { expect, test } from "@playwright/test";
import { register, sql, uid } from "./helpers";

test("teacher adds questions; student gets hints, feedback, a lesson test and a history", async ({ browser }) => {
  const [{ page: gv, email, errors }, { page: hs, email: hsEmail, errors: e2 }] = await Promise.all([register(browser, "Cô Hà", "teacher"), register(browser, "Bảo", "student", "7")]);
  const name = `Ratios ${uid()}`;
  const id = sql(`insert into lessons (topic_id, title_en, title_vi, content_en, position, published, created_by) select (select id from topics where grade=7 limit 1), '${name}', '${name}', 'A ratio compares two numbers.', 901, true, p.id from profiles p where email='${email}' returning id`);
  sql(`insert into vocabulary (lesson_id, term_en, meaning_vi, position) values ('${id}', 'ratio', 'tỉ số', 1)`);
  try {
    await gv.goto(`/teacher/lessons/${id}/activities`);
    await expect(gv.getByText("AI chưa bật")).toBeVisible();
    const form = gv.locator("form").filter({ has: gv.getByLabel("Thuộc bước") });
    await form.getByLabel("Thuộc bước").selectOption("practice");
    await form.getByLabel("Loại câu hỏi").selectOption("numeric");
    await form.getByLabel("Câu hỏi tiếng Anh").fill("Find the ratio $-3 : 4$ as a fraction.");
    await form.getByLabel("Bản dịch câu hỏi").fill("Viết tỉ số dưới dạng phân số.");
    await form.getByLabel(/^Đáp án/).fill("-3/4");
    await form.getByLabel("Giải thích tiếng Việt").fill("Lấy -3 chia cho 4.");
    await form.getByRole("button", { name: "Lưu và duyệt" }).click();
    await expect(gv.getByText("Luyện tập (1/1 đã duyệt)")).toBeVisible();
    const box = gv.getByRole("textbox", { name: "ratio", exact: true });
    await expect(box).toHaveValue(/^\/ˈreɪʃ/);

    // Grade -> chapter -> lesson.
    await hs.goto("/lessons?grade=7");
    await hs.getByRole("link", { name: new RegExp(name) }).click();
    await expect(hs.getByText(/^\/ˈreɪʃ/).first()).toBeVisible();
    await hs.getByRole("switch").uncheck();
    await expect(hs.getByText("tỉ số", { exact: true })).toBeHidden();
    await hs.getByRole("link", { name: /Luyện tập.*Practice/ }).click();
    await expect(hs.getByText("Viết tỉ số dưới dạng phân số.")).toBeHidden();
    await hs.getByRole("switch").check();
    await expect(hs.getByText("Viết tỉ số dưới dạng phân số.")).toBeVisible();
    await hs.getByLabel("Đáp số").fill("3/4");
    await hs.getByRole("button", { name: "Kiểm tra" }).click();
    await expect(hs.getByText(/sai dấu/)).toBeVisible();
    await expect(hs.getByText("Lấy -3 chia cho 4.")).toHaveCount(0);
    await hs.getByRole("button", { name: "Xem đáp án" }).click();
    await expect(hs.getByText("Lấy -3 chia cho 4.")).toBeVisible();
    await hs.getByRole("button", { name: "Làm lại" }).click();
    await hs.getByLabel("Đáp số").fill("-0,75");
    await hs.getByRole("button", { name: "Kiểm tra" }).click();
    await expect(hs.getByText("Đúng rồi!")).toBeVisible();

    await hs.getByRole("link", { name: /Kiểm tra cuối bài.*Lesson test/ }).click();
    await hs.getByRole("button", { name: "Bắt đầu kiểm tra" }).click();
    await hs.getByLabel("Đáp số").fill("-3/4");
    await hs.reload();
    await expect(hs.getByLabel("Đáp số")).toHaveValue("-3/4");
    await hs.getByRole("button", { name: "Nộp bài" }).click();
    await expect(hs.getByText("10/10")).toBeVisible();
    await hs.goto("/progress");
    await expect(hs.getByRole("row", { name: new RegExp(name) })).toContainText("1/1");
    await expect(hs.getByRole("link", { name: "Kiểm tra cuối bài: 10/10" })).toBeVisible();
    await hs.goto(`/teacher/lessons/${id}/activities`);
    await expect(hs).toHaveURL(/\/student$/);

    // The history belongs to the account, not the device.
    const again = await (await browser.newContext()).newPage();
    await again.goto("/login");
    await again.getByLabel("Email").fill(hsEmail);
    await again.getByLabel("Mật khẩu").fill("password-123");
    await again.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(again).toHaveURL(/\/student$/);
    await again.goto(`/lessons/${id}?step=practice`);
    await expect(again.getByText("Đã làm đúng")).toBeVisible();
    expect([...errors, ...e2]).toEqual([]);
  } finally {
    sql(`delete from lessons where id='${id}'`);
  }
});
