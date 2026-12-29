import { expect, test, type Page } from "@playwright/test";
import { register, sql } from "./helpers";

// Grade 6, Lesson 27 from the school's own file. Runs only where that file was imported (npm run import).
const SHA = "afda25151ee79fbfd9afb71b3a1464b9d80db408960394e2461799070eabc59a";
const HERE = `source_id = (select id from material_sources where sha256 = '${SHA}') and (lesson_no = 27 or (chapter_no = 6 and kind = 'answer_key'))`;
type Row = { id: string; type: string; answer: string };
const items = (lesson: string, where: string): Row[] => JSON.parse(sql(`select coalesce(json_agg(json_build_object('id', i.id, 'type', i.type, 'answer', k.answer) order by i.position), '[]') from lesson_items i join lesson_item_keys k on k.item_id = i.id where i.lesson_id = '${lesson}' and i.approved and ${where}`));

async function fill(page: Page, card: ReturnType<Page["locator"]>, x: Row) {
  if (x.type === "mcq" || x.type === "truefalse") await card.locator(`input[name="${x.id}"][value="${x.answer}"]`).check();
  else await card.locator("input, textarea").first().fill(x.type === "open" ? "My solution" : x.answer.split("|")[0]);
}

test("Lesson 27, Grade 6: approved, completed with the additions, then studied through all seven steps", async ({ browser }) => {
  test.setTimeout(120_000);
  const state = sql(`select count(*) filter (where status = 'pending') || '/' || count(*) from material_sections where ${HERE}`);
  // Never touch a lesson someone is already reviewing.
  test.skip(state !== "6/6", "Lesson 27 is not imported here, or its review has started");
  const [{ page: gv, email, errors }, { page: hs, email: mail, errors: e2 }] = await Promise.all([register(browser, "Cô Hà", "teacher", "6"), register(browser, "Em Bình", "student", "6")]);
  const owner = sql(`select uploaded_by from material_sources where sha256 = '${SHA}'`);
  let lesson = "";
  gv.on("dialog", (d) => void d.accept());
  try {
    sql(`update material_sources set rights = 'permitted', rights_note = 'test', uploaded_by = (select id from profiles where email = '${email}') where sha256 = '${SHA}';
      update material_flags set resolved_at = now() where section_id in (select id from material_sections where ${HERE}) and resolved_at is null;
      select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, false) from profiles where email = '${email}';
      select approve_sections(array(select id from material_sections where ${HERE})); select publish_sections(array(select id from material_sections where ${HERE}))`);
    lesson = sql(`select distinct lesson_id from material_sections where lesson_id is not null and ${HERE}`);

    await gv.goto(`/teacher/lessons/${lesson}/activities`);
    await gv.getByRole("button", { name: "Tạo hoạt động" }).click();
    await expect(gv.getByText("Luyện tập (0/", { exact: false })).toBeVisible();
    await gv.getByRole("button", { name: "Thêm vào bản nháp" }).click();
    await expect(gv.getByText("Đã thêm bản nháp: 10 câu hỏi", { exact: false })).toBeVisible();
    expect(sql(`select title_vi from lessons where id = '${lesson}'`)).toBe("Bài 27. Hai bài toán về phân số");
    // Drafts and suggestions stay with the teacher.
    await hs.goto(`/lessons/${lesson}?step=practice`);
    await expect(hs.getByRole("button", { name: "Kiểm tra" })).toHaveCount(0);

    // Questions with a suggestion are opened and saved one by one, the rest approved by step.
    const suggested = JSON.parse(sql(`select json_agg(i.id order by i.position) from lesson_items i join lesson_item_keys k on k.item_id = i.id where i.lesson_id = '${lesson}' and k.suggestion is not null`)) as string[];
    expect(suggested.length).toBeGreaterThan(8);
    for (let i = 0; i < suggested.length; i++) {
      const card = gv.locator("li.card").filter({ hasText: "Có đề xuất AI" }).first();
      await card.getByText("Sửa", { exact: true }).click();
      await card.getByRole("button", { name: "Lưu và duyệt" }).click();
      await expect.poll(() => sql(`select count(*) from lesson_item_keys where item_id = any (array['${suggested.join("','")}']::uuid[]) and suggestion is null`)).toBe(String(i + 1));
      await expect(gv.getByText("Có đề xuất AI")).toHaveCount(suggested.length - i - 1);
    }
    for (;;) {
      const all = gv.getByRole("button", { name: /^Duyệt cả \d+ câu nháp/ }), n = await all.count();
      if (!n) break;
      await all.first().click();
      await expect(all).toHaveCount(n - 1);
    }
    for (const s of JSON.parse(sql(`select json_agg(section_id) from section_translations where section_id in (select id from material_sections where lesson_id = '${lesson}')`)) as string[]) {
      await gv.goto(`/teacher/lessons/${lesson}/activities?translate=${s}`);
      await gv.getByRole("button", { name: "Lưu bản dịch" }).click();
      await expect.poll(() => sql(`select approved from section_translations where section_id = '${s}'`)).toBe("t");
    }

    await hs.goto("/lessons?grade=6");
    await hs.getByRole("link", { name: /^Chương 6/ }).click();
    await hs.getByRole("link", { name: /Bài 27\. Hai bài toán/ }).click();
    await expect(hs.getByText("Tìm giá trị phân số của một số cho trước.").first()).toBeVisible();
    for (const step of ["objectives", "words", "notation", "sentences", "paragraph"]) {
      await hs.goto(`/lessons/${lesson}?step=${step}`);
      for (const x of items(lesson, `i.step = '${step}'`)) {
        const card = x.type === "mcq" || x.type === "truefalse" ? hs.locator("form.card").filter({ has: hs.locator(`input[name="${x.id}"]`) }) : hs.locator("form.card").filter({ has: hs.getByRole("textbox") }).filter({ has: hs.getByRole("button", { name: "Kiểm tra", exact: true }) }).first();
        await fill(hs, card, x);
        await card.getByRole("button", { name: "Kiểm tra", exact: true }).click();
        await expect.poll(() => sql(`select correct from lesson_answers where item_id = '${x.id}' order by id desc limit 1`), { message: `${step} ${x.type} ${x.answer}` }).toBe("t");
      }
      await hs.getByRole("button", { name: /^Xong, sang bước/ }).click();
      await expect.poll(() => sql(`select count(*) from lesson_steps where lesson_id = '${lesson}' and step = '${step}'`)).toBe("1");
    }
    await hs.goto(`/lessons/${lesson}?step=practice`);
    const cards = hs.locator("form.card").filter({ has: hs.getByRole("button", { name: /^(Kiểm tra|Lưu và đối chiếu đáp án)$/ }) });
    const practice = items(lesson, "i.step = 'practice'");
    await expect(cards).toHaveCount(practice.length);
    for (const x of practice) {
      const card = cards.first();
      await fill(hs, card, x);
      await card.getByRole("button", { name: /^(Kiểm tra|Lưu và đối chiếu đáp án)$/ }).click();
      if (x.type === "open") await hs.getByRole("button", { name: "Em làm đúng" }).first().click();
      await expect.poll(() => sql(`select correct from lesson_answers where item_id = '${x.id}' order by id desc limit 1`), { message: `practice ${x.type} ${x.answer}` }).toBe("t");
    }

    await hs.goto(`/lessons/${lesson}?step=test`);
    await hs.getByRole("button", { name: "Bắt đầu kiểm tra" }).click();
    await expect(hs.getByRole("button", { name: "Nộp bài" })).toBeVisible();
    const chosen = JSON.parse(sql(`select array_to_json(item_ids) from lesson_attempts where lesson_id = '${lesson}'`)) as string[];
    const byId = new Map(items(lesson, "true").map((x) => [x.id, x]));
    let box = 0;
    for (const x of chosen.map((c) => byId.get(c)!)) {
      if (x.type === "mcq" || x.type === "truefalse") await hs.locator(`input[name="${x.id}"][value="${x.answer}"]`).check();
      else await hs.locator("main").getByRole("textbox").nth(box++).fill(x.answer.split("|")[0]);
    }
    await hs.getByRole("button", { name: "Nộp bài" }).click();
    await expect(hs.getByText("10/10")).toBeVisible();
    expect(sql(`select count(*) from lesson_progress p join profiles u on u.id = p.student_id where p.lesson_id = '${lesson}' and u.email = '${mail}'`)).toBe("1");

    // The student's own dashboard.
    await hs.goto("/student");
    await expect(hs.getByText("7/7 bước")).toBeVisible();
    await expect(hs.getByText("7 từ, từ 1 bài", { exact: false }).or(hs.getByText("từ 1 bài đã xong bước Từ vựng", { exact: false })).first()).toBeVisible();
    await expect(hs.getByRole("heading", { name: "Luyện trong bài học" })).toBeVisible();
    if (process.env.SHOTS) for (const [w, n] of [[1280, "wide"], [390, "phone"]] as const) { await hs.setViewportSize({ width: w, height: 900 }); await hs.screenshot({ path: `${process.env.SHOTS}/student-${n}.png`, fullPage: true }); }
    expect([...errors, ...e2]).toEqual([]);
  } finally {
    sql(`update material_sections set published = false, published_at = null, status = 'pending', reviewed_by = null, reviewed_at = null, lesson_id = null where ${HERE};
      update material_flags set resolved_at = null where section_id in (select id from material_sections where ${HERE});
      update material_sources set rights = 'unknown', rights_note = '', uploaded_by = ${owner ? `'${owner}'` : "null"} where sha256 = '${SHA}'`);
    if (lesson) sql(`delete from lessons where id = '${lesson}'; delete from topics t where t.grade = 6 and t.chapter_no = 6 and not exists (select 1 from lessons where topic_id = t.id)`);
  }
});
