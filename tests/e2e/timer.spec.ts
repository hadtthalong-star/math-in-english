import { expect, test } from "@playwright/test";
import { register, sql } from "./helpers";

test("a test submits itself when time runs out", async ({ browser }) => {
  const { page, email } = await register(browser, "Giang", "student", "6");
  await page.goto("/tests");
  await page.getByRole("link", { name: "Mở bài" }).first().click();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  sql(`update attempts set expires_at = now() + interval '5 seconds' where student_id = (select id from profiles where email = '${email}')`);
  await page.reload();
  await page.getByRole("radio").nth(1).check();
  await expect(page.getByText("Đã lưu")).toBeVisible();
  await expect(page.getByText("1 trên 5 điểm")).toBeVisible({ timeout: 12_000 });
});
