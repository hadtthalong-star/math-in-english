import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { register, sql } from "./helpers";

// The whole Grade 8 book, from corrections to questions. Runs only where the school's file was imported (npm run import).
const SHA = "756444b0976f48899e06ac026f45934fa634a2c6adce77f4c803bdb0aed9c933";
const PDF = "resources/111 GRADE 8.pdf";
const SRC = `(select id from material_sources where sha256 = '${SHA}')`;

test("a whole book: corrected, compared with its PDF, published and prepared", async ({ browser }) => {
  test.setTimeout(150_000);
  const fresh = sql(`select count(*) > 0 and bool_and(status = 'pending' and fixes = '{}') from material_sections where source_id = ${SRC}`);
  // Never touch a book someone is already reviewing.
  test.skip(fresh !== "t", "Grade 8 is not imported here, or its review has started");
  const [{ page: gv, email, errors }, { page: hs, errors: e2 }] = await Promise.all([register(browser, "Cô Thu", "teacher", "8"), register(browser, "Em An", "student", "8")]);
  const owner = sql(`select uploaded_by from material_sources where sha256 = '${SHA}'`), id = sql(`select ${SRC}`);
  // What the review changes, to put back afterwards.
  sql(`create table private.e2e_book as select id, kind, chapter_no, chapter_title, lesson_no, lesson_title, items from material_sections where source_id = '${id}'`);
  gv.on("dialog", (d) => void d.accept());
  try {
    sql(`update material_sources set rights = 'permitted', rights_note = 'test', uploaded_by = (select id from profiles where email = '${email}') where id = '${id}'`);
    await gv.goto(`/teacher/materials/${id}`);
    await gv.getByRole("button", { name: "Áp dụng đính chính" }).click();
    await expect(gv.getByRole("heading", { name: /Đính chính đã đối chiếu với PDF \((\d+)\/\1 / })).toBeVisible({ timeout: 20_000 });
    await expect(gv.getByRole("button", { name: "Áp dụng đính chính" })).toHaveCount(0);
    expect(sql(`select count(*) from material_flags f join material_sections s on s.id = f.section_id where s.source_id = '${id}' and f.level = 'error' and f.resolved_at is null`)).toBe("0");

    if (existsSync(PDF)) {
      await gv.goto("/teacher/materials");
      await expect(gv.getByLabel(/Tệp học liệu/)).toBeEnabled();
      await gv.getByLabel(/Tệp học liệu/).setInputFiles(PDF);
      await gv.getByRole("button", { name: "Tải lên và trích xuất" }).click();
      await expect(gv).toHaveURL(new RegExp(`${id}\\?same=`));
      const sheet = sql(`select id from material_sections where source_id = '${id}' and kind = 'worksheet' and lesson_no = 30`);
      await gv.goto(`/teacher/materials/${id}/${sheet}`);
      const link = gv.getByRole("link", { name: /^Mở bản PDF ở trang/ });
      const href = (await link.getAttribute("href"))!;
      expect(href).toMatch(/#page=\d+$/);
      expect((await gv.request.get(href)).headers()["content-type"]).toBe("application/pdf");
      await gv.goto(`/teacher/materials/${id}`);
    }

    for (const c of await gv.locator("details.card > summary").all()) if (/Chương/.test(await c.innerText())) await c.click();
    const chapter = gv.getByRole("button", { name: /^Duyệt cả chương/ });
    for (let n = await chapter.count(); n; n--) { await chapter.first().click(); await expect(chapter).toHaveCount(n - 1, { timeout: 15_000 }); }
    await expect.poll(() => sql(`select count(*) from material_sections where source_id = '${id}' and status = 'pending' and kind <> 'other' and chapter_no is not null`)).toBe("0");
    await gv.reload();
    await gv.getByRole("button", { name: /^Xuất bản \d+ mục/ }).click();
    await expect(gv.getByRole("button", { name: "Tạo hoạt động cho mọi bài" })).toBeVisible({ timeout: 40_000 });
    expect(sql(`select count(*) from material_sections where source_id = '${id}' and status = 'approved' and not published`)).toBe("0");
    await gv.getByRole("button", { name: "Tạo hoạt động cho mọi bài" }).click();
    await expect(gv.getByText(/câu nháp cho \d+ bài/)).toBeVisible({ timeout: 60_000 });
    await gv.getByRole("button", { name: "Duyệt các câu có đáp án gốc" }).click();
    await expect(gv.getByText(/câu có đáp án gốc\./)).toBeVisible({ timeout: 30_000 });
    // Nothing drafted by AI was approved on the way.
    expect(sql(`select count(*) from lesson_items i join lesson_item_keys k on k.item_id = i.id join lessons l on l.id = i.lesson_id where i.approved and (i.ai or k.answer = '') and l.id in (select lesson_id from material_sections where source_id = '${id}')`)).toBe("0");

    const lesson = sql(`select distinct lesson_id from material_sections where source_id = '${id}' and lesson_no = 30 and lesson_id is not null`);
    await hs.goto(`/lessons/${lesson}?step=practice`);
    await expect(hs.getByText("Favourable outcomes: A: 4, 6.")).toHaveCount(0);
    await gv.goto(`/teacher/lessons/${lesson}/activities`);
    const card = gv.locator("li.card").filter({ hasText: "Đáp án nháp do AI soạn" });
    await expect(card).toHaveCount(6);
    if (process.env.SHOTS) await gv.screenshot({ path: `${process.env.SHOTS}/drafts.png`, fullPage: true });
    await card.first().getByRole("button", { name: "Duyệt kèm đáp án nháp" }).click();
    await expect(card).toHaveCount(5);
    expect(sql(`select i.ai and i.approved and k.answer like 'Possible outcomes: 1, 2%' and k.suggestion is null from lesson_items i join lesson_item_keys k on k.item_id = i.id where i.lesson_id = '${lesson}' and i.source_key = 'ex1'`)).toBe("t");
    if (process.env.SHOTS) { await gv.goto(`/teacher/materials/${id}`); await gv.getByText(/^Xem \d+ thay đổi/).click(); await gv.screenshot({ path: `${process.env.SHOTS}/book.png`, fullPage: true }); }
    expect([...errors, ...e2]).toEqual([]);
  } finally {
    sql(`delete from lessons where id in (select lesson_id from material_sections where source_id = '${id}');
      update material_sections s set status = 'pending', published = false, published_at = null, lesson_id = null, fixes = '{}', reviewed_by = null, reviewed_at = null, kind = o.kind, chapter_no = o.chapter_no, chapter_title = o.chapter_title,
        lesson_no = o.lesson_no, lesson_title = o.lesson_title, items = o.items from private.e2e_book o where o.id = s.id;
      update material_flags set resolved_at = null, resolved_by = null where source_id = '${id}' and resolved_by = (select id from profiles where email = '${email}');
      update material_sources set rights = 'unknown', rights_note = '', uploaded_by = '${owner}' where id = '${id}'; drop table private.e2e_book;
      delete from topics t where t.grade = 8 and t.chapter_no is not null and not exists (select 1 from lessons where topic_id = t.id)`);
  }
});
