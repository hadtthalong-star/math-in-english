import { expect, test } from "@playwright/test";
import { PASSWORD, register, sql, uid } from "./helpers";

test("signed-out visitors and students stay out of staff pages", async ({ browser, page }) => {
  await page.goto("/teacher/tests");
  await expect(page).toHaveURL(/\/login\?next=/);
  const { page: hs } = await register(browser, "Chi");
  for (const path of ["/teacher", "/teacher/questions/new", "/admin", "/admin/users"]) {
    await hs.goto(path);
    await expect(hs).toHaveURL(/\/student$/);
  }
});

test("admin promotes, locks and manages topics", async ({ browser }) => {
  const [{ page: ad, errors }, { page: hs, email }] = await Promise.all([register(browser, "Quản trị", "admin"), register(browser, "Dũng")]);
  await ad.goto(`/admin/users?q=${email}`);
  await ad.getByLabel("Vai trò").last().selectOption("teacher");
  await ad.getByRole("button", { name: "Lưu" }).click();
  await expect.poll(() => sql(`select role from profiles where email='${email}'`)).toBe("teacher");
  await hs.goto("/teacher");
  await expect(hs.getByRole("heading", { name: "Quản lý lớp học" })).toBeVisible();
  await ad.reload();
  await ad.getByLabel("Cho phép vào").uncheck();
  await ad.getByRole("button", { name: "Lưu" }).click();
  await expect.poll(() => sql(`select active from profiles where email='${email}'`)).toBe("f");
  await hs.goto("/lessons");
  await expect(hs.getByRole("heading", { name: "Tài khoản đang bị khóa" })).toBeVisible();
  const topic = `Chủ đề ${uid()}`;
  await ad.goto("/admin/topics");
  await ad.getByLabel("Tiêu đề tiếng Anh").first().fill("Temp");
  await ad.getByLabel("Tiêu đề tiếng Việt").first().fill(topic);
  await ad.getByRole("button", { name: "Thêm chủ đề" }).click();
  await ad.getByText(topic).click();
  ad.on("dialog", (d) => d.accept());
  await ad.locator("details[open]").getByRole("button", { name: "Xóa chủ đề" }).click();
  await expect(ad.getByText(topic)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("password reset by email", async ({ browser }) => {
  const { page, email } = await register(browser, "Em");
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.goto("/forgot");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Gửi liên kết" }).click();
  await expect(page.getByText("đã được gửi")).toBeVisible();
  const api = "http://127.0.0.1:54324/api/v1";
  let id = "";
  await expect.poll(async () => (id = (await (await page.request.get(`${api}/search?query=to:${email}`)).json()).messages?.[0]?.ID ?? "")).not.toBe("");
  const body = (await (await page.request.get(`${api}/message/${id}`)).json()).Text as string;
  await page.goto(body.match(/https?:\/\/[^\s)]+verify[^\s)]+/)![0]);
  await expect(page).toHaveURL(/\/reset$/);
  await page.getByLabel("Mật khẩu mới").fill("new-password-9");
  await page.getByRole("button", { name: "Lưu mật khẩu" }).click();
  await expect(page).toHaveURL(/3000\/$/);
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.goto("/login?next=//evil.example");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByText("Email hoặc mật khẩu không đúng.")).toBeVisible();
  await page.getByLabel("Mật khẩu").fill("new-password-9");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/student$/);
});

test("changing the password needs the old one and signs out other devices", async ({ browser }) => {
  const { page, email } = await register(browser, "Khang");
  const phone = await (await browser.newContext()).newPage();
  await phone.goto("/login");
  await phone.getByLabel("Email").fill(email);
  await phone.getByLabel("Mật khẩu").fill(PASSWORD);
  await phone.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(phone).toHaveURL(/\/student$/);
  await page.goto("/account");
  const change = async (current: string) => {
    await page.getByLabel("Mật khẩu hiện tại").fill(current);
    await page.getByLabel(/^Mật khẩu mới/).fill("brand-new-pass");
    await page.getByLabel("Nhập lại mật khẩu mới").fill("brand-new-pass");
    await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  };
  await change("not-my-password");
  await expect(page.getByText("Mật khẩu hiện tại không đúng.")).toBeVisible();
  await change(PASSWORD);
  await expect(page.getByText("Đã đổi mật khẩu và đăng xuất")).toBeVisible();
  expect(sql(`select count(*) from auth.sessions s join auth.users u on u.id = s.user_id where u.email = '${email}'`)).toBe("1");
});
