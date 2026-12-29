// The AI modes of the Worksheet Studio in the browser, with a stand-in for the Claude API.
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { sheetDocx } from "../../src/lib/teach/docx";
import { register, sql, uid } from "./helpers";

test.use({ baseURL: "http://127.0.0.1:3001" });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAPklEQVRIie3VQQ0AMAwCwAnABY7wL2Yytscl/TdpKHfSPZljcZ06wjXvVAUSlTlIFIvDYrEYLA6LxWK+YvEC5QBcz50IRlgAAAAASUVORK5CYII=", "base64");
let server: Server, reply: unknown;
const asked: string[] = [];
test.beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      asked.push(body);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send("message_start", { message: { id: "m", type: "message", role: "assistant", model: "stand-in", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: JSON.stringify(reply) } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
      send("message_stop", {});
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(3999, "127.0.0.1", r));
});
test.afterAll(() => { server.close(); });

test("AI writes similar exercises and converts a Vietnamese Word file; the teacher has to check them", async ({ browser }) => {
  const tag = uid();
  const { page: gv, email, errors } = await register(browser, `Cô ${tag}`, "teacher");
  const src = sql(`insert into material_sources (file_name, title, grade, sha256, size_bytes, kind, uploaded_by, status, rights) select '${tag}', '${tag}', 8, '${randomBytes(32).toString("hex")}', 1, 'docx', id, 'ready', 'permitted' from profiles where email='${email}' returning id`);
  const blocks = JSON.stringify([{ k: "p", at: "1", runs: [{ t: "x", s: "Exercise 1. Calculate 2 + 3." }] }]);
  sql(`insert into material_sections (source_id, position, grade, kind, chapter_no, lesson_no, lesson_title, title, at_from, at_to, blocks, status, published) values ('${src}', 1, 8, 'worksheet', 42, 88, 'Sums ${tag}', '', '1', '2', $j$${blocks}$j$, 'approved', true)`);
  try {
    const open = async () => {
      await gv.goto(`/teacher/worksheets?grade=8&lesson=${encodeURIComponent(key)}`);
      await gv.waitForLoadState("networkidle");
    };
    await gv.goto("/teacher/worksheets?grade=8");
    await gv.waitForLoadState("networkidle");
    await gv.getByRole("combobox", { name: "Chương", exact: true }).selectOption("42");
    await gv.getByRole("combobox", { name: "Bài", exact: true }).selectOption({ label: `Bài 88. Sums ${tag}` });
    await expect(gv).toHaveURL(/lesson=/);
    const key = new URL(gv.url()).searchParams.get("lesson")!;

    // Similar exercises
    const task = { type: "numeric", prompt: "Calculate $4 + 5$.", prompt_vi: "", options: [], options_vi: [], unit: "", answer: "9", explanation: "$4 + 5 = 9$" };
    const similar = async () => {
      await gv.getByRole("radio", { name: /^AI tạo bài tương tự/ }).check();
      await gv.getByRole("checkbox", { name: /Exercise 1/ }).check();
      await gv.getByLabel("Số câu").fill("1");
      await gv.getByRole("button", { name: "AI tạo phiếu" }).click();
      await expect(gv).toHaveURL(/\/teacher\/docs\//);
    };
    reply = { intro: "Work alone.", questions: [{ ...task, based_on: "Exercise 1" }] };
    await similar();
    await expect(gv.getByText("AI tạo, tương tự Exercise 1")).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("Calculate 2 + 3");
    await gv.getByRole("button", { name: "Lưu và duyệt" }).click();
    await expect(gv.getByText(/kiểm tra/i).and(gv.locator('[role="alert"], [role="status"]')).first()).toBeVisible();
    await expect(gv.getByText("Đã duyệt lúc")).toHaveCount(0);
    await gv.getByRole("checkbox", { name: /^Tôi đã đọc và kiểm tra/ }).check();
    await gv.getByRole("button", { name: "Lưu và duyệt" }).click();
    await expect(gv.getByText("Đã duyệt lúc")).toBeVisible();
    // The same request again is answered without AI.
    await open();
    await similar();
    await expect(gv.getByText("Đã có phiếu tạo từ đúng yêu cầu này")).toBeVisible();
    expect(asked).toHaveLength(1);

    // Conversion of a Word file with a formula and a picture
    const file = sheetDocx({ title: "Phiếu", grade: 8, sheet: "", intro: "", both: false, key: false, draft: false, media: new Map([["a.png", { data: PNG, ext: "png", w: 10, h: 10 }]]), questions: [
      { type: "numeric", prompt: "Tính $\\frac{1}{2}+1$.\n[[image:a.png|10|10|]]", options: [], unit: "", answer: "", explanation: "" }, { type: "open", prompt: "Chứng minh tam giác ABC cân tại A.", options: [], unit: "", answer: "", explanation: "" }] });
    reply = { title: "Fractions", intro: "", questions: [{ ...task, prompt: "Work out $\\frac{1}{2}+1$.\n[[PIC1]]", prompt_vi: "Tính $\\frac{1}{2}+1$.\n[[PIC1]]", answer: "3/2", explanation: "", answer_given: false, picture: true }] };
    await open();
    await gv.getByRole("radio", { name: /^Chuyển phiếu tiếng Việt/ }).check();
    await gv.locator('input[name="upload"]').setInputFiles({ name: "phieu.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from(file) });
    await gv.getByRole("button", { name: "Chuyển sang tiếng Anh" }).click();
    await expect(gv).toHaveURL(/\/teacher\/docs\//);
    await expect(gv.getByText("AI chuyển từ bản tiếng Việt")).toBeVisible();
    await expect(gv.getByText(/dòng trong bản gốc chưa thấy trong phiếu/)).toBeVisible();
    await expect(gv.locator("main li.card img")).toHaveCount(1);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain("\\\\frac{1}{2}");
    expect(sql(`select count(*) from storage.objects where bucket_id='sheets' and name like '%.docx' and owner_id=(select id::text from profiles where email='${email}')`)).toBe("0");

    // A question the teacher wrote without an answer: AI fills the gap in the editor, and that has to be checked too.
    await gv.getByRole("button", { name: "Thêm câu hỏi" }).click();
    await gv.getByRole("textbox", { name: "Đề bài (tiếng Anh)" }).last().fill("Calculate $6 + 6$.");
    reply = { items: [{ id: "n1", answer: "12", hint_en: "", hint_vi: "", explanation_en: "$6 + 6 = 12$", explanation_vi: "", prompt_vi: "Tính $6 + 6$." }] };
    await gv.getByRole("button", { name: "AI bổ sung phần còn thiếu (1 câu)" }).click();
    await expect(gv.getByText("AI đã bổ sung 1 câu")).toBeVisible();
    await expect(gv.getByText("AI viết: đáp án, lời giải")).toHaveCount(2);
    await expect(gv.getByRole("checkbox", { name: /^Tôi đã đọc và kiểm tra/ })).toHaveCount(2);
    expect(errors).toEqual([]);
  } finally {
    sql(`delete from material_sources where id='${src}'`);
  }
});
