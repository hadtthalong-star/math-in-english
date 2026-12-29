import { execFileSync } from "node:child_process";
import { expect, type Browser, type Page } from "@playwright/test";

const DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const sql = (q: string) => execFileSync("psql", [DB, "-qAtc", q], { encoding: "utf8" }).trim();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const PASSWORD = "password-123";

/** Registers through the real form, then sets the role in the local database. */
export async function register(browser: Browser, name: string, role = "student", grade = "9"): Promise<{ page: Page; email: string; errors: string[] }> {
  const page = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const email = `${uid()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(PASSWORD);
  await page.getByLabel("Lớp").selectOption(grade);
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page).toHaveURL(/\/student$/);
  if (role !== "student") {
    sql(`update profiles set role='${role}' where email='${email}'`);
    await page.goto(role === "admin" ? "/admin" : "/teacher");
  }
  return { page, email, errors };
}
