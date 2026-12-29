import { expect, test } from "@playwright/test";
import { register, uid } from "./helpers";

test("student studies a lesson, its words, and switches language", async ({ browser }) => {
  const { page, errors } = await register(browser, "An", "student", "8");
  await page.getByRole("link", { name: "Bắt đầu học" }).click();
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Xem nghĩa" }).click();
    await page.getByRole("button", { name: "Đã nhớ" }).click();
  }
  await expect(page.getByText("Em đã thuộc cả 4 từ.")).toBeVisible();
  await page.getByRole("button", { name: /^Xong, sang bước/ }).click();
  await expect(page.locator(".katex-display").first()).toBeVisible();
  await page.getByRole("button", { name: "Xem bản tiếng Việt" }).click();
  await expect(page.getByRole("heading", { name: "Ý chính" })).toBeVisible();
  await page.getByRole("button", { name: "Hoàn thành bài học" }).click();
  await expect(page).toHaveURL(/\/lessons\?grade=8/);
  await expect(page.getByText("Đã học", { exact: true })).toHaveCount(1);
  await page.goto("/student");
  await expect(page.getByText("1/2")).toBeVisible();
  await page.goto("/glossary");
  await expect(page.getByText("hypotenuse", { exact: true })).toBeVisible();
  await expect(page.getByText("numerator", { exact: true })).toHaveCount(0);
  await page.getByLabel("Tìm từ").fill("mẫu số");
  await page.getByRole("button", { name: "Tìm", exact: true }).click();
  await expect(page.getByText("denominator", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Maths glossary" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("teacher writes a lesson that students see only once published", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, errors }, { page: hs }] = await Promise.all([register(browser, "Thầy Nam", "teacher"), register(browser, "Bình")]);
  await gv.goto("/teacher/lessons/new");
  await gv.locator('select[name="topic_id"]').selectOption({ label: "Phương trình bậc hai" });
  await gv.getByLabel("Tiêu đề tiếng Anh").fill(`Vieta ${tag}`);
  await gv.getByLabel("Tiêu đề tiếng Việt").fill(`Vi-ét ${tag}`);
  await gv.getByLabel("Nội dung tiếng Anh").fill("## Sum of roots\n$$x_1+x_2=-\\frac{b}{a}$$");
  await gv.getByRole("button", { name: "Thêm từ" }).click();
  await gv.getByLabel("Thuật ngữ tiếng Anh").fill("sum");
  await gv.getByLabel("Nghĩa tiếng Việt").fill("tổng");
  await gv.getByRole("button", { name: "Lưu bài học" }).click();
  await expect(gv).toHaveURL(/lessons\/[0-9a-f-]{36}$/);
  const url = gv.url().replace("/teacher", "");
  expect((await hs.goto(url))!.status()).toBe(404);
  await gv.getByLabel("Công bố cho học sinh").check();
  await gv.getByRole("button", { name: "Lưu bài học" }).click();
  await expect(gv.getByText("Đã lưu bài học.")).toBeVisible();
  await hs.goto(`${url}?step=paragraph`);
  await expect(hs.getByRole("heading", { name: "Sum of roots" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("student practises with instant feedback", async ({ browser }) => {
  const { page, errors } = await register(browser, "Hoa", "student", "9");
  await page.getByRole("link", { name: "Luyện tập", exact: true }).click();
  const card = page.locator("form").filter({ hasText: "Find the discriminant" });
  await card.getByLabel("Đáp số").fill("7");
  await card.getByRole("button", { name: "Kiểm tra" }).click();
  await expect(card.getByText("Chưa đúng.")).toBeVisible();
  await card.getByRole("button", { name: "Làm lại" }).click();
  await card.getByLabel("Đáp số").fill("25");
  await card.getByRole("button", { name: "Kiểm tra" }).click();
  await expect(card.getByText("Đúng rồi!")).toBeVisible();
  await page.goto("/progress");
  await expect(page.getByText("1/1")).toBeVisible();
  expect(errors).toEqual([]);
});
