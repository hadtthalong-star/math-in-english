import { expect, test } from "@playwright/test";
import { makeDocx } from "../make-docx";
import { register, sql, uid } from "./helpers";

// A stand-in microphone, so that recording can be tested.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

test("a Word file is imported, reviewed, permitted, published and withdrawn", async ({ browser }) => {
  // Grade 7 keeps this away from the lessons other tests look at.
  // Only what earlier runs of this test left behind.
  sql("delete from lessons where id in (select lesson_id from material_sections s join material_sources m on m.id = s.source_id where m.title like 'Sample % GRADE 7'); delete from material_sources where title like 'Sample % GRADE 7'");
  const [teacher, admin, student] = await Promise.all([register(browser, "Cô Lan", "teacher"), register(browser, "Quản trị", "admin"), register(browser, "Em Mai", "student", "7")]);
  const name = `Sample ${uid()} GRADE 7`;
  const file = { name: `${name}.docx`, mimeType: "application/octet-stream", buffer: Buffer.from(makeDocx(name, 7)) };
  const p = teacher.page;

  await p.goto("/teacher/materials");
  await expect(p.getByLabel(/Tệp học liệu/)).toBeEnabled();
  await p.getByLabel(/Tệp học liệu/).setInputFiles(file);
  await expect(p.getByLabel("Khối lớp")).toHaveValue("7");
  await p.getByRole("button", { name: "Tải lên và trích xuất" }).click();
  await expect(p).toHaveURL(/\/teacher\/materials\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  const source = p.url();

  // The same file is recognised and not processed again.
  await p.goto("/teacher/materials");
  await expect(p.getByLabel(/Tệp học liệu/)).toBeEnabled();
  await p.getByLabel(/Tệp học liệu/).setInputFiles(file);
  await p.getByRole("button", { name: "Tải lên và trích xuất" }).click();
  await expect(p.getByText("không xử lý lại")).toBeVisible();

  // Vocabulary: a formula, a correction beside the original, a warning to settle.
  await p.getByRole("main").getByRole("link", { name: /^Từ vựng/ }).click();
  await expect(p.locator("main .katex").first()).toBeVisible();
  const cell = p.locator("td", { hasText: "tử số" }).last();
  await cell.hover();
  await cell.getByRole("link", { name: "Sửa" }).click();
  await p.getByLabel("Nội dung sửa").fill("tử số (phân số)");
  await p.getByRole("button", { name: "Lưu bản sửa" }).click();
  await expect(p.getByText("1 chỗ đã sửa")).toBeVisible();
  await expect(p.getByLabel("Nội dung sửa")).toHaveCount(0);
  await p.getByRole("button", { name: "Đã kiểm tra" }).click();
  await expect(p.getByText("Không còn lỗi hay cảnh báo")).toBeVisible();
  await p.getByRole("button", { name: "Duyệt mục này" }).click();
  await expect(p.getByText("Chờ quản trị viên xác nhận")).toBeVisible();
  await expect(p.getByRole("button", { name: "Xuất bản" })).toHaveCount(0);

  // A whole lesson, then a project.
  await p.goto(source);
  p.on("dialog", (d) => void d.accept());
  await p.getByRole("button", { name: /^Duyệt \d+ mục không có lỗi/ }).first().click();
  await expect(p.getByText(/đang chờ quản trị viên/)).toBeVisible();

  await admin.page.goto(source);
  await admin.page.getByLabel(/Tình trạng/).selectOption("permitted");
  await admin.page.getByLabel(/Căn cứ/).fill("Test letter");
  await admin.page.getByRole("button", { name: "Lưu quyền sử dụng" }).click();
  await expect(admin.page.getByText("Được phép sử dụng").first()).toBeVisible();

  await student.page.goto("/materials");
  await expect(student.page.getByText("chưa có học liệu")).toBeVisible();
  await p.reload();
  await p.getByRole("button", { name: /^Xuất bản \d+ mục/ }).click();
  await expect(p.getByText("Đã xuất bản", { exact: true }).first()).toBeVisible();

  const s = student.page;
  await s.reload();
  await s.getByRole("link", { name: "Lesson 1. Comparing fractions" }).click();
  await s.getByRole("link", { name: /Từ vựng.*Word level/ }).click();
  await expect(s.getByText("tử số (phân số)")).toBeVisible();
  await s.getByRole("link", { name: /Luyện tập.*Practice/ }).click();
  await expect(s.getByText("Exercise 2. Write a fraction between them.")).toBeVisible();
  await expect(s.getByText("The first.")).toHaveCount(0);
  await s.getByRole("link", { name: /Đoạn văn và lời giải/ }).click();
  const img = s.getByRole("img", { name: "A square" });
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  // The same address on the next visit, so the browser reuses the picture.
  const src = await img.getAttribute("src");
  await s.reload();
  await expect(s.getByRole("img", { name: "A square" })).toHaveAttribute("src", src!);
  // Activities come from the file; the model answer opens only after the student has written something.
  const activities = `${new URL(s.url()).pathname.replace("/lessons", "/teacher/lessons")}/activities`;
  await p.goto(activities);
  await p.getByRole("button", { name: "Tạo hoạt động" }).click();
  await expect(p.getByText(/Đáp án của chương này chưa được duyệt/)).toBeVisible();
  await p.goto(source);
  await p.getByRole("main").getByRole("link", { name: /^Phiếu bài tập/ }).click();
  await expect(p.getByText("Thiếu đáp án", { exact: true })).toHaveCount(1);
  await p.getByLabel("Dòng đáp án").selectOption("");
  await p.getByRole("button", { name: "Lưu liên kết" }).click();
  await expect(p.getByText("Chưa liên kết với dòng đáp án nào.")).toBeVisible();
  await p.getByLabel("Dòng đáp án").selectOption({ index: 1 });
  await p.getByRole("button", { name: "Lưu liên kết" }).click();
  await expect(p.getByText("The first.")).toBeVisible();
  await p.goto(source);
  await p.getByRole("main").getByRole("link", { name: /^Đáp án/ }).click();
  await p.getByRole("button", { name: "Duyệt mục này" }).click();
  await expect(p.getByRole("button", { name: "Duyệt mục này" })).toHaveCount(0);
  await p.goto(activities);
  await p.getByRole("button", { name: "Tạo hoạt động" }).click();
  await expect(p.locator("p", { hasText: "The first." })).toHaveCount(1);
  await p.getByRole("button", { name: /^Duyệt cả/ }).last().click();
  await expect(p.getByText("Luyện tập (2/2 đã duyệt)")).toBeVisible();
  await s.getByRole("link", { name: /Luyện tập.*Practice/ }).click();
  const first = s.locator("form").filter({ hasText: "Exercise 1" });
  await first.getByLabel("Bài làm của em").fill("The first one");
  await expect(s.getByText("The first.")).toHaveCount(0);
  await first.getByRole("button", { name: "Lưu và đối chiếu đáp án" }).click();
  await expect(first.getByText("The first.")).toBeVisible();
  await first.getByRole("button", { name: "Em làm đúng" }).click();
  await expect(first.getByText("Đúng rồi!")).toBeVisible();
  await s.getByRole("link", { name: /Mẫu câu.*Sentence/ }).click();
  await s.getByRole("button", { name: /^Ghi âm/ }).first().click();
  await s.getByRole("button", { name: /^Dừng ghi âm/ }).click();
  await expect(s.getByLabel("Bản ghi của em")).toBeVisible();
  await s.goto(source);
  await expect(s).toHaveURL(/\/student$/);

  // A mini project becomes a draft assignment with the rubric from the file.
  await p.goto(source);
  await p.getByRole("link", { name: /A FAIR PIZZA/ }).click();
  await p.getByText("Sửa phân loại").click();
  await p.getByLabel("Loại mục").selectOption("other");
  await p.getByRole("button", { name: "Lưu phân loại" }).click();
  await expect(p.getByRole("heading", { name: "Chưa phân loại", level: 1 })).toBeVisible();
  await p.getByLabel("Loại mục").selectOption("mini_project");
  await p.getByRole("button", { name: "Lưu phân loại" }).click();
  await expect(p.getByRole("heading", { name: "Mini Project", level: 1 })).toBeVisible();
  await p.getByRole("button", { name: "Duyệt mục này" }).click();
  await p.getByRole("button", { name: "Xuất bản" }).click();
  await p.getByRole("button", { name: /Tạo bản nháp Mini Project/ }).click();
  await expect(p).toHaveURL(/\/teacher\/projects\/[0-9a-f-]{36}$/);
  await expect(p.locator("input[value='Correct mathematics']").first()).toBeVisible();

  await admin.page.getByLabel(/Tình trạng/).selectOption("unknown");
  await admin.page.getByRole("button", { name: "Lưu quyền sử dụng" }).click();
  await expect(admin.page.getByText("Chưa xác nhận quyền sử dụng").first()).toBeVisible();
  await s.goto("/materials");
  await expect(s.getByText("chưa có học liệu")).toBeVisible();
  expect([...teacher.errors, ...admin.errors, ...student.errors]).toEqual([]);
});
