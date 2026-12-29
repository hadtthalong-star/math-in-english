import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { register, sql, uid } from "./helpers";

let n = 0;
const p = (s: string) => ({ k: "p", at: String(++n), runs: [{ t: "x", s }] });
const table = (rows: string[][]) => ({ k: "t", at: String(++n), rows: rows.map((r) => r.map((c) => ({ blocks: [p(c)] }))) });

test("teacher finds, copies, presents, teaches and sets work; student does it", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, email, errors: e1 }, { page: hs, email: student, errors: e2 }] = await Promise.all([register(browser, `Cô Mai ${tag}`, "teacher"), register(browser, `An ${tag}`)]);

  // One lesson of source material, approved and published.
  const src = sql(`insert into material_sources (file_name, title, grade, sha256, size_bytes, kind, uploaded_by, status, rights) select '${tag}', '${tag}', 9, '${randomBytes(32).toString("hex")}', 1, 'docx', id, 'ready', 'permitted' from profiles where email='${email}' returning id`);
  const add = (kind: string, blocks: object[], pos: number, published = true) => sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, lesson_title, title, at_from, at_to, blocks, status, published) values ('${src}', ${pos}, 9, '${kind}', 1, 77, 'Circles ${tag}', '', '1', '2', $j$${JSON.stringify(blocks)}$j$, 'approved', ${published}) returning id`);
  add("vocabulary", [table([["English", "Vietnamese", "Example sentence"], ["radius", "bán kính", "The radius is 3 cm."], ["chord", "dây cung", "AB is a chord."]])], 1);
  add("lesson_plan", [
    p("PART 1. LESSON RATIONALE AND CURRICULUM ALIGNMENT"), p("1. Lesson Rationale"), p("Private reason"), p("2. Expected Learning Outcomes"), p("Find the radius."), p("5. Success Criteria"), p("I can find a radius."),
    p("PART 3. FEI LEARNING PROCESS"), p("PHASE 1. LAUNCH – 15 minutes"), p("Look at the wheel."), p("Expected insight. HIDDEN-ONE"), p("PHASE 2. INVESTIGATION"), p("Activity 1. Measure"), p("Measure it."), p("PHASE 3. SYNTHESIS – 10 minutes"), p("Say it."),
    p("PART 4. ASSESSMENT"), p("9. Formative Assessment"), p("Watch."), p("10. Exit Ticket"), p("What is a radius?"), p("Answers. HIDDEN-TWO"), p("11. Differentiated Practice"), p("Foundation"), p("13. Teacher Reflection"), p("Did everyone measure?"),
  ], 2, false);
  const sheet = add("worksheet", [p("Exercise 1. Calculate 2 + 3."), p("Exercise 2. Calculate 10 - 4.")], 3);
  const key = add("answer_key", [table([["Lesson", "Answers"], [`Lesson 77. Circles ${tag}`, "Ex 1: 5. Ex 2: 6."]])], 4, false);
  sql(`insert into material_links values ('${sheet}', '${key}', (select blocks->0->'rows'->1->0->'blocks'->0->>'at' from material_sections where id='${key}'))`);

  try {
    // Vocabulary: search without accents, favourite
    await gv.goto("/teacher");
    await gv.getByRole("main").getByRole("link", { name: /^Vocabulary Bank/ }).click();
    await expect(gv).toHaveURL(/bank\/vocabulary$/);
    await gv.waitForLoadState("networkidle");
    await gv.locator('select[name="grade"]').selectOption("9");
    await expect(gv).toHaveURL(/grade=9/);
    await gv.getByLabel("Tìm kiếm").fill(`ban kinh ${tag}`);
    await gv.getByRole("button", { name: "Tìm", exact: true }).click();
    await expect(gv).toHaveURL(/q=ban/);
    await expect(gv.getByRole("row", { name: /radius/ })).toHaveCount(1);
    await expect(gv.getByRole("row", { name: /chord/ })).toHaveCount(0);
    await gv.getByLabel("Tìm kiếm").fill(tag);
    await gv.getByRole("button", { name: "Tìm", exact: true }).click();
    await expect(gv.getByRole("row", { name: /chord/ })).toHaveCount(1);
    await gv.getByRole("button", { name: "Lưu yêu thích: radius" }).click();
    await expect(gv.getByRole("button", { name: "Bỏ yêu thích: radius" })).toBeVisible();
    await gv.goto("/teacher/favourites");
    await expect(gv.getByRole("link", { name: "radius" })).toBeVisible();

    // Classroom English: edit a copy of a shared phrase
    await gv.goto("/teacher/classroom");
    await gv.getByRole("link", { name: "Sửa bản sao: Draw a diagram and label it." }).click();
    await expect(gv.locator('textarea[name="text_en"]')).toHaveValue("Draw a diagram and label it.");
    await gv.locator('textarea[name="text_en"]').fill(`Draw a circle ${tag}.`);
    await gv.getByRole("button", { name: "Lưu mẫu câu" }).click();
    await expect(gv.getByText(`Draw a circle ${tag}.`).first()).toBeVisible();
    await expect(gv.getByText("Draw a diagram and label it.").first()).toBeVisible();

    // Plan: original structure, then an own copy
    await gv.goto(`/teacher/bank/plans?q=${tag}`);
    await gv.getByRole("main").getByRole("link", { name: `Circles ${tag}` }).click();
    for (const h of ["5. Success Criteria", "PHASE 1. LAUNCH – 15 minutes", "9. Formative Assessment", "10. Exit Ticket", "11. Differentiated Practice", "13. Teacher Reflection"]) await expect(gv.getByRole("heading", { name: h })).toBeVisible();
    await expect(gv.getByRole("heading", { name: "PART 3. FEI LEARNING PROCESS" })).toBeVisible();
    const original = gv.url();
    await gv.getByRole("button", { name: "Tạo bản sao để sửa" }).click();
    await expect(gv).toHaveURL(/\/teacher\/docs\//);
    const copy = gv.url();
    await gv.getByRole("button", { name: "Sửa: 5. Success Criteria" }).click();
    await gv.getByRole("textbox", { name: "5. Success Criteria" }).fill("I can measure $r = 3$.");
    await gv.getByRole("button", { name: "Thêm hoạt động vào Phase 2" }).click();
    await gv.getByLabel("Tên phần và thời gian").fill("Activity 2. Compare");
    await gv.getByRole("button", { name: "Lưu bản của tôi" }).click();
    await expect(gv.getByText("Đã lưu bản của tôi")).toBeVisible();
    await gv.reload();
    await expect(gv.getByRole("heading", { name: "Activity 2. Compare" })).toBeVisible();
    await gv.goto(original);
    await expect(gv.getByText("I can find a radius.")).toBeVisible();

    // Slides: answers and private notes stay off the screen
    await gv.goto(copy);
    await gv.getByRole("link", { name: "Trình chiếu" }).click();
    await gv.getByRole("button", { name: /^Bắt đầu trình chiếu/ }).click();
    const stage = gv.getByRole("dialog", { name: "Trình chiếu" });
    const total = Number((await stage.getByText(/^1 \/ \d+$/).innerText()).split("/")[1]);
    let seen = "";
    for (let i = 1; i <= total; i++) {
      await expect(stage.getByText(`${i} / ${total}`)).toBeVisible();
      seen += await stage.innerText();
      if (i < total) await gv.keyboard.press("ArrowRight");
    }
    expect(seen).toContain("Look at the wheel.");
    expect(seen).not.toMatch(/HIDDEN|Private reason|Did everyone/);
    await stage.getByRole("button", { name: "Kết thúc" }).click();
    await expect(stage).toBeHidden();

    // Teaching record
    await gv.goto(copy);
    await gv.getByText("Dạy theo kế hoạch này và ghi nhận tiến trình").click();
    await gv.getByRole("button", { name: "Bắt đầu ghi nhận" }).click();
    await expect(gv).toHaveURL(/\/teacher\/log\//);
    await gv.getByLabel("PHASE 1. LAUNCH – 15 minutes").check();
    await gv.getByLabel("Phút thực tế").first().fill("18");
    await gv.getByLabel("Did everyone measure?").fill("Two groups needed help.");
    await gv.getByLabel("Tiết dạy đã hoàn thành").check();
    await gv.getByRole("button", { name: "Lưu nhật ký" }).click();
    await expect(gv.getByText("đánh dấu hoàn thành")).toBeVisible();
    await gv.reload();
    await expect(gv.getByLabel("Did everyone measure?")).toHaveValue("Two groups needed help.");
    await gv.goto("/teacher/log");
    await expect(gv.getByText("Đã hoàn thành")).toBeVisible();

    // Worksheet: copied with its answers, set for a class
    const cls = sql(`insert into classes (name, grade, school_year, teacher_id, join_code) select '9Z ${tag}', 9, '2026-2027', id, '${tag.slice(-6).toUpperCase()}' from profiles where email='${email}' returning id`);
    sql(`insert into enrollments (class_id, student_id) select '${cls}', id from profiles where email='${student}'`);
    await gv.goto(`/teacher/view/${sheet}`);
    await gv.getByRole("button", { name: "Tạo bản sao để sửa" }).click();
    await expect(gv).toHaveURL(/\/teacher\/docs\//);
    await expect(gv.getByLabel(/^Đáp số/).first()).toHaveValue("5");
    await expect(gv.getByRole("link", { name: "Giao cho lớp" })).toHaveCount(0);
    await gv.getByRole("button", { name: "Lưu và duyệt" }).click();
    await gv.getByRole("link", { name: "Giao cho lớp" }).click();
    await gv.locator('select[name="class_id"]').selectOption(cls);
    await gv.getByLabel("Lời nhắn cho học sinh").fill("Finish today.");
    await gv.getByRole("button", { name: "Giao nhiệm vụ" }).click();
    await expect(gv).toHaveURL(/\/teacher\/tasks\//);
    const task = gv.url();

    await hs.goto("/student");
    await expect(hs.getByText("Finish today.")).toBeVisible();
    await hs.getByRole("listitem").filter({ hasText: "Finish today." }).getByRole("link", { name: "Làm bài" }).click();
    await hs.getByLabel("Đáp số").nth(0).fill("5");
    await hs.getByLabel("Đáp số").nth(1).fill("7");
    hs.on("dialog", (d) => d.accept());
    await hs.getByRole("button", { name: "Nộp bài" }).click();
    await expect(hs.getByText("Đúng 1/2 câu máy chấm")).toBeVisible();
    // A student cannot open teacher pages.
    await hs.goto(original);
    await expect(hs).toHaveURL(/\/student$/);

    await gv.goto(task);
    await expect(gv.getByText("1/1", { exact: true })).toBeVisible();
    await gv.getByText(`An ${tag}`).click();
    await gv.getByLabel("Nhận xét cho học sinh").fill("Check question 2.");
    await gv.getByRole("button", { name: "Gửi nhận xét" }).click();
    await expect(gv.getByText("Đã gửi nhận xét")).toBeVisible();
    await hs.goto("/tasks");
    await expect(hs.getByText("Check question 2.")).toBeVisible();

    // AI says plainly that it is off without a key
    await gv.goto("/teacher/assistant");
    await expect(gv.getByText(/AI chưa bật/)).toBeVisible();
    expect([...e1, ...e2]).toEqual([]);
  } finally {
    sql(`delete from material_sources where id='${src}'`);
  }
});
