import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { register, sql, uid } from "./helpers";

let n = 0;
const p = (s: string) => ({ k: "p", at: String(++n), runs: [{ t: "x", s }] });
const table = (rows: string[][]) => ({ k: "t", at: String(++n), rows: rows.map((r) => r.map((c) => ({ blocks: [p(c)] }))) });

/** One published lesson of source material and a class with its students. */
function setup(tag: string, teacher: string, students: string[], sections: [string, object[]][]) {
  const owner = `(select id from profiles where email='${teacher}')`;
  const topic = sql("select id from topics where grade=9 order by position limit 1");
  const lesson = sql(`insert into lessons (topic_id, title_en, title_vi, position, published, created_by) values ('${topic}', 'Circles ${tag}', 'Đường tròn ${tag}', 950, true, ${owner}) returning id`);
  const src = sql(`insert into material_sources (file_name, title, grade, sha256, size_bytes, kind, uploaded_by, status, rights) values ('${tag}', '${tag}', 9, '${randomBytes(32).toString("hex")}', 1, 'docx', ${owner}, 'ready', 'permitted') returning id`);
  const ids = sections.map(([kind, blocks], i) => sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, lesson_title, title, at_from, at_to, blocks, status, published, lesson_id) values ('${src}', ${i + 1}, 9, '${kind}', 1, 77, 'Circles ${tag}', 'Round ${tag}', '1', '2', $j$${JSON.stringify(blocks)}$j$, 'approved', true, '${lesson}') returning id`));
  const cls = sql(`insert into classes (name, grade, school_year, teacher_id, join_code) values ('9C ${tag}', 9, '2026-2027', ${owner}, upper(right('${tag}', 8))) returning id`);
  for (const s of students) sql(`insert into enrollments (class_id, student_id) select '${cls}', id from profiles where email='${s}'`);
  return { topic, lesson, ids, cls, clean: () => sql(`delete from attempts where test_id in (select id from tests where class_id='${cls}'); delete from tests where class_id='${cls}'; delete from submissions where project_id in (select id from projects where class_id='${cls}'); delete from projects where title_en like '%${tag}%'; delete from questions where lesson_id='${lesson}'; delete from lessons where id='${lesson}'; delete from material_sources where id='${src}'`) };
}

test("exit ticket from original questions: taken, marked by the teacher, reported by skill", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, email, errors: e1 }, { page: hs, email: student, errors: e2 }] = await Promise.all([register(browser, `Cô Hoa ${tag}`, "teacher"), register(browser, `Bình ${tag}`)]);
  const at = setup(tag, email, [student], [
    ["vocabulary", [table([["English", "Vietnamese", "Example sentence"], ["radius", "bán kính", "The radius is 3 cm."], ["chord", "dây cung", "AB is a chord."], ["arc", "cung", "This arc is long."], ["centre", "tâm", "O is the centre."]])]],
    ["worksheet", [p(`Exercise 1. Explain why every radius of ${tag} is equal.`)]],
  ]);
  try {
    // From the original into the bank, once
    await gv.goto(`/teacher/questions/source?grade=9&topic=${at.topic}&lesson=${at.lesson}`);
    await gv.getByRole("checkbox", { name: /What does radius mean/i }).check();
    await gv.getByRole("checkbox", { name: new RegExp(`every radius of ${tag}`) }).check();
    await gv.getByRole("button", { name: "Thêm câu đã chọn vào ngân hàng" }).click();
    await expect(gv.getByText("Đã thêm 2 câu vào ngân hàng.")).toBeVisible();
    await expect(gv.getByRole("checkbox", { name: new RegExp(`every radius of ${tag}`) })).toBeDisabled();

    // Exit ticket: scope is required, questions are drawn by skill
    await gv.goto("/teacher/tests");
    await gv.getByRole("main").getByRole("link", { name: /^Exit Ticket Vài câu/ }).click();
    await expect(gv.locator('select[name="kind"]')).toHaveValue("exit");
    await expect(gv.getByLabel("Thời gian (phút)")).toHaveValue("5");
    await gv.getByLabel("Tiêu đề tiếng Anh").fill(`Exit ${tag}`);
    await gv.getByLabel("Tiêu đề tiếng Việt").fill(`Phiếu cuối giờ ${tag}`);
    await gv.locator('select[name="grade"]').selectOption("9");
    await gv.locator('select[name="topic_id"]').selectOption(at.topic);
    await gv.locator('select[name="lesson_id"]').selectOption(at.lesson);
    await gv.getByLabel("Giao cho").selectOption({ label: `9C ${tag}` });
    const bank = gv.getByRole("group", { name: "Ngân hàng câu hỏi" });
    await expect(bank.getByRole("button", { name: "Thêm", exact: true })).toHaveCount(2);
    await bank.getByLabel("Word", { exact: true }).fill("1");
    await bank.getByLabel("Maths", { exact: true }).fill("1");
    await bank.getByLabel("Sentence", { exact: true }).fill("1");
    await bank.getByRole("button", { name: "Rút câu" }).click();
    await expect(bank.getByText("Ngân hàng chưa đủ câu cho: Sentence.")).toBeVisible();
    await expect(gv.getByText("Câu hỏi: 2 câu, 2 điểm")).toBeVisible();
    await gv.getByLabel("Công bố cho học sinh").check();
    await gv.getByRole("button", { name: "Lưu bài kiểm tra" }).click();
    await expect(gv).toHaveURL(/tests\/[0-9a-f-]{36}$/);
    const url = gv.url();

    await hs.goto("/tests");
    await expect(hs.getByRole("heading", { name: "Exit Ticket" })).toBeVisible();
    await hs.locator("li").filter({ hasText: `Phiếu cuối giờ ${tag}` }).getByRole("link", { name: "Mở bài" }).click();
    await hs.getByRole("button", { name: "Bắt đầu" }).click();
    await hs.getByRole("radio", { name: "bán kính" }).check();
    await hs.getByLabel(/Bài viết của em/).fill("They all join the centre to the circle.");
    await hs.getByRole("button", { name: "Nộp bài" }).click();
    await expect(hs.getByText("Chờ chấm tự luận")).toBeVisible();

    await gv.goto("/teacher");
    await gv.getByRole("link", { name: `Chấm bài của Bình ${tag}` }).click();
    await expect(gv.getByText("They all join the centre to the circle.")).toBeVisible();
    const points = gv.getByRole("spinbutton");
    await points.fill("0.5");
    await gv.getByRole("textbox", { name: /^Nhận xét câu/ }).fill("Say “segment”.");
    await gv.getByRole("button", { name: "Lưu điểm" }).click();
    await expect(gv.getByText("7.5/10")).toBeVisible();
    await hs.reload();
    await expect(hs.getByText("7.5/10")).toBeVisible();
    await expect(hs.getByText("Say “segment”.")).toBeVisible();

    await gv.goto(url);
    const row = gv.getByRole("row", { name: new RegExp(`Bình ${tag}`) });
    await expect(row.last()).toContainText("100%");
    await expect(row.last()).toContainText("50%");
    await hs.goto("/tests");
    await expect(hs.getByRole("heading", { name: "Năng lực của em theo từng kĩ năng" })).toBeVisible();
    await expect(hs.getByRole("cell", { name: "7.5/10" })).toBeVisible();

    await gv.getByRole("button", { name: "Tạo bản nháp cho lớp này" }).click();
    await expect(gv).not.toHaveURL(url);
    await expect(gv.getByText("Câu hỏi: 2 câu, 2 điểm")).toBeVisible();
    expect([...e1, ...e2]).toEqual([]);
  } finally { at.clean(); }
});

test("original mini project set for groups, handed in together and graded by rubric", async ({ browser }) => {
  const tag = uid();
  const [{ page: gv, email, errors: e1 }, { page: a, email: ea, errors: e2 }, { page: b, email: eb, errors: e3 }] = await Promise.all([register(browser, `Cô Hà ${tag}`, "teacher"), register(browser, `An ${tag}`), register(browser, `Bảo ${tag}`)]);
  const at = setup(tag, email, [ea, eb], [["mini_project", [
    p("Overview"), p("Group Size: 2 students"), p("Final Products:"), p("A poster"), p("Project Goal"), p("Find round things."), p("Required Contents"), p("Three circles."), p("Rules of Engagement"), p("Share the work."),
    p("Q&A Session"), p("Answer two questions."), p("Suggested Mathematical Expressions"), p("The radius is …"), p("Assessment Rubric (10 points)"), table([["Criterion", "Points"], ["Accuracy", "6"], ["English", "4"], ["Total", "10"]]),
  ]]]);
  try {
    await gv.goto("/teacher/projects");
    await gv.locator("li").filter({ hasText: `Round ${tag}` }).getByRole("button", { name: "Tạo bản nháp để giao" }).click();
    await expect(gv).toHaveURL(/projects\/[0-9a-f-]{36}$/);
    for (const h of ["Overview", "Project Goal", "Required Contents", "Final Products", "Rules of Engagement", "Q&A Session", "Suggested Mathematical Expressions"]) await expect(gv.getByRole("heading", { name: h, exact: true })).toBeVisible();
    await expect(gv.getByText("tổng 10 điểm")).toBeVisible();
    await gv.getByRole("button", { name: "Sửa: Final Products" }).click();
    await gv.getByRole("textbox", { name: "Final Products" }).fill("A poster and slides");
    await gv.getByLabel(/^Làm theo nhóm/).check();
    await gv.getByLabel("Công bố cho học sinh").check();
    await gv.getByRole("button", { name: "Lưu dự án" }).click();
    await expect(gv.getByText("Làm theo nhóm cần giao cho một lớp cụ thể.")).toBeVisible();
    await gv.getByLabel("Giao cho").selectOption({ label: `9C ${tag}` });
    await gv.getByRole("button", { name: "Lưu dự án" }).click();

    // No group yet: nothing to hand in
    await expect(gv.getByRole("button", { name: "Chia ngẫu nhiên" })).toBeVisible();
    const id = gv.url().split("/").at(-1)!;
    await a.goto(`/projects/${id}`);
    await expect(a.getByText("Em chưa có nhóm.")).toBeVisible();
    await gv.getByRole("button", { name: "Chia ngẫu nhiên" }).click();
    await gv.getByLabel("Tên nhóm").fill("Circles");
    await gv.getByRole("button", { name: "Lưu nhóm" }).click();
    await expect(gv.getByText("Đã lưu nhóm.").or(gv.getByRole("heading", { name: "Nhóm (1)" })).first()).toBeVisible();

    await a.reload();
    await expect(a.getByText(`Circles: An ${tag}, Bảo ${tag}`)).toBeVisible();
    await expect(a.getByText("A poster and slides")).toBeVisible();
    await a.getByLabel("Bài viết").fill("Our poster.");
    await a.getByLabel(/Tệp đính kèm/).setInputFiles(["one", "two"].map((x) => ({ name: `${x}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4 ${x}`) })));
    await expect(a.getByText("two.pdf")).toBeVisible();
    await a.getByRole("button", { name: "Nộp bài" }).click();
    await expect(a.getByText("Đã nộp lúc")).toBeVisible();
    // The other member continues the same work and keeps its files
    await b.goto(`/projects/${id}`);
    await expect(b.getByLabel("Bài viết")).toHaveValue("Our poster.");
    await expect(b.getByText("one.pdf")).toBeVisible();
    await b.getByLabel("Bài viết").fill("Our better poster.");
    await b.getByRole("button", { name: "Nộp lại" }).click();
    await expect(b.getByText(`Người nộp: Bảo ${tag}`).or(b.getByText("Đã nộp lúc"))).toBeVisible();

    await gv.goto("/teacher");
    await gv.locator("li").filter({ hasText: `Round ${tag}` }).getByRole("link", { name: "Chấm" }).click();
    await expect(gv.getByText("Our better poster.")).toBeVisible();
    const file = await gv.request.get((await gv.getByRole("link", { name: "Mở tệp two.pdf" }).getAttribute("href"))!);
    expect(await file.text()).toBe("%PDF-1.4 two");
    for (const [i, v] of ["5", "3.5"].entries()) await gv.locator('input[name="score"]').nth(i).fill(v);
    await gv.getByLabel("Nhận xét").fill("Clear poster.");
    await gv.getByRole("button", { name: "Lưu điểm" }).click();
    await expect(gv.getByText("Đã chấm 8.5/10")).toBeVisible();
    for (const s of [a, b]) {
      await s.goto(`/projects/${id}`);
      await expect(s.getByText("Kết quả: 8.5/10")).toBeVisible();
      await expect(s.getByText("Clear poster.")).toBeVisible();
      await s.goto("/progress");
      await expect(s.getByRole("cell", { name: "8.5/10" })).toBeVisible();
    }
    expect([...e1, ...e2, ...e3]).toEqual([]);
  } finally { at.clean(); }
});
