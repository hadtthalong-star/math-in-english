import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { expect, test } from "@playwright/test";
import { register, sql, uid } from "./helpers";

test("dashboards show recorded work only, and the administrator exports it to Excel", async ({ browser }) => {
  const [{ page: gv, email, errors }, { page: hs, email: mail, errors: e2 }, { page: ad, errors: e3 }] = await Promise.all([register(browser, "Cô Thu", "teacher"), register(browser, "=Em Lan", "student", "7"), register(browser, "Quản trị", "admin")]);
  const name = `D ${uid()}`, me = `(select id from profiles where email='${email}')`, stu = `(select id from profiles where email='${mail}')`;
  const lesson = sql(`insert into lessons (topic_id, title_en, title_vi, content_en, position, published, created_by) values ((select id from topics where grade=7 limit 1), '${name}', 'Bài ${name}', 'Text.', 904, true, ${me}) returning id`);
  try {
    sql(`insert into vocabulary (lesson_id, term_en, meaning_vi, position) values ('${lesson}', 'ratio', 'tỉ số', 1)`);
    const item = sql(`insert into lesson_items (lesson_id, step, type, prompt_en, position, approved) values ('${lesson}', 'words', 'numeric', 'Half of 10', 1, true) returning id`);
    sql(`insert into lesson_item_keys (item_id, answer) values ('${item}', '5') on conflict (item_id) do update set answer = '5'`);
    const cls = sql(`insert into classes (name, grade, school_year, teacher_id, join_code) values ('${name}', 7, '2026-2027', ${me}, '${uid().slice(-8).toUpperCase()}') returning id`);
    sql(`insert into enrollments (class_id, student_id) values ('${cls}', ${stu}); insert into assignments (class_id, created_by, kind, title, lesson_id, step, due_at) values ('${cls}', ${me}, 'lesson', 'Task ${name}', '${lesson}', 'words', now() - interval '1 day')`);

    // Before any work: no invented figures.
    await gv.goto("/teacher");
    await expect(gv.getByRole("heading", { name: `Tình hình lớp: ${name}` })).toBeVisible();
    await expect(gv.getByRole("row", { name: /Em Lan/ })).toContainText("Chưa học");
    await expect(gv.getByText("Chưa có câu trả lời sai nào được ghi nhận.")).toBeVisible();
    await hs.goto("/student");
    // Work set for the whole grade by other tests may be there too.
    const todo = async () => Number((await hs.getByRole("heading", { name: /^Nhiệm vụ chưa hoàn thành/ }).textContent())!.match(/\d+/)![0]);
    const before = await todo();
    await expect(hs.getByText(`Task ${name}`)).toBeVisible();
    await expect(hs.getByText("Quá hạn")).toBeVisible();
    await expect(hs.getByText("Chưa có từ nào.", { exact: false })).toBeVisible();

    await hs.goto(`/lessons/${lesson}?step=words`);
    await hs.getByLabel("Đáp số").fill("20");
    await hs.getByRole("button", { name: "Kiểm tra", exact: true }).click();
    await expect(hs.getByText("Chưa đúng.")).toBeVisible();
    await hs.getByRole("button", { name: /^Xong, sang bước/ }).click();
    await expect.poll(() => sql(`select count(*) from lesson_steps where lesson_id='${lesson}'`)).toBe("1");
    await hs.goto("/student");
    await expect(hs.getByText(`Task ${name}`)).toHaveCount(0);
    expect(await todo()).toBeLessThan(before);
    await expect(hs.getByRole("link", { name: "ratio tỉ số" })).toBeVisible();
    await hs.goto("/progress");
    await expect(hs.getByRole("heading", { name: "Kết quả 3 mức độ", exact: false })).toBeVisible();

    await gv.reload();
    await expect(gv.getByText("1/1 em sai")).toBeVisible();
    await expect(gv.getByRole("row", { name: /Em Lan/ })).toContainText("1/1");
    await expect(gv.getByRole("row", { name: new RegExp(`Task ${name}`) })).toContainText("1/1");
    if (process.env.SHOTS) for (const [w, n] of [[1280, "wide"], [390, "phone"]] as const) { await gv.setViewportSize({ width: w, height: 900 }); await gv.screenshot({ path: `${process.env.SHOTS}/teacher-${n}.png`, fullPage: true }); }

    await ad.goto("/admin");
    await expect(ad.getByRole("row", { name: new RegExp(name) }).first()).toContainText("1/1");
    if (process.env.SHOTS) for (const [w, n] of [[1280, "wide"], [390, "phone"]] as const) { await ad.setViewportSize({ width: w, height: 900 }); await ad.screenshot({ path: `${process.env.SHOTS}/admin-${n}.png`, fullPage: true }); }
    const [file] = await Promise.all([ad.waitForEvent("download"), ad.getByRole("link", { name: "Xuất Excel" }).click()]);
    expect(file.suggestedFilename()).toMatch(/^math-in-english_\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d\.xlsx$/);
    const path = await file.path();
    if (process.env.SHOTS) await file.saveAs(`${process.env.SHOTS}/export.xlsx`);
    const sheets = Object.entries(unzipSync(readFileSync(path))).filter(([k]) => k.includes("worksheets/")).map(([, v]) => strFromU8(v)).join("");
    expect(sheets).toContain(name);
    expect(sheets).toContain("=Em Lan");
    expect(sheets).not.toContain("<f>");
    expect(sheets).not.toContain(mail);
    await ad.goto("/admin?from=2025-01-01&to=2025-01-31");
    await expect(ad.getByText("Chưa có hoạt động nào trong khoảng thời gian này.").first()).toBeVisible();

    // Only administrators get the file.
    for (const p of [gv, hs]) expect((await p.request.get("/admin/export")).headers()["content-type"]).not.toContain("spreadsheet");
    expect([...errors, ...e2, ...e3]).toEqual([]);
  } finally {
    sql(`delete from lessons where id='${lesson}'`);
  }
});
