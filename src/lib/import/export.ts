// Turns an imported file into small per-lesson files and a report for teachers. Pure functions: no files, no network.
import { flagText, KIND_LABEL, place } from "../materials";
import { keyRows, pairUp, type KeyRow } from "../lesson/source";
import { blockText, type Fixes } from "./text";
import type { Block, FlagCode, Item, Kind } from "./types";

export type StoredSection = {
  id: string; kind: Kind; grade: number; chapter_no: number | null; chapter_title: string; lesson_no: number | null; lesson_title: string;
  title: string; at_from: string; at_to: string; page: number | null; blocks: Block[]; items: Item[]; fixes: Fixes; status: string; published: boolean;
};
export type StoredFlag = { section_id: string | null; code: FlagCode; level: "error" | "warn"; at: string; detail: string };
export type StoredLink = { worksheet_id: string; key_id: string; key_at: string };
export type Imported = { file: string; sha256: string; grade: number; sections: StoredSection[]; flags: StoredFlag[]; links: StoredLink[] };

const vi = (text: string) => text;
const LESSON_KINDS: Kind[] = ["objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet", "useful_language"];
const two = (n: number | null) => String(n ?? 0).padStart(2, "0");
/** ch01-l04 for a lesson, ch01 for what a whole chapter shares, ch00 for what has no chapter yet. */
const fileOf = (s: StoredSection) => `ch${two(s.chapter_no)}${s.lesson_no ? `-l${two(s.lesson_no)}` : ""}`;

export function digest(src: Imported) {
  const rows = src.sections.filter((s) => s.kind === "answer_key").flatMap((s) => keyRows(s.blocks, s.fixes).map((r) => ({ ...r, key: s.id })));
  const rowOf = (id: string): KeyRow | undefined => { const l = src.links.find((x) => x.worksheet_id === id); return l && rows.find((r) => r.key === l.key_id && r.at === l.key_at); };
  const groups = Map.groupBy([...src.sections].sort((a, b) => (a.chapter_no ?? 0) - (b.chapter_no ?? 0) || (a.lesson_no ?? 999) - (b.lesson_no ?? 999)), fileOf);
  return [...groups].map(([name, sections]) => {
    const s0 = sections[0];
    const ids = new Set(sections.map((s) => s.id));
    const sheets = sections.filter((s) => s.kind === "worksheet").map((s) => ({ row: rowOf(s.id), pairs: pairUp(s.blocks, s.fixes, rowOf(s.id)) }));
    return {
      name, chapter: s0.chapter_no, lesson: s0.lesson_no,
      title: s0.lesson_no ? `Lesson ${s0.lesson_no}. ${s0.lesson_title}` : s0.chapter_no ? `Chapter ${s0.chapter_no}. ${s0.chapter_title}` : "",
      sections, sheets, flags: src.flags.filter((f) => f.section_id && ids.has(f.section_id)).sort((a, b) => a.at.localeCompare(b.at, "en", { numeric: true }) || a.detail.localeCompare(b.detail, "en", { numeric: true })),
      missing: s0.lesson_no ? LESSON_KINDS.filter((k) => k !== "useful_language" && !sections.some((s) => s.kind === k)) : [],
    };
  });
}
type Group = ReturnType<typeof digest>[number];

/** File name -> content. Text uses the app's own format: $TeX$, **bold**. Corrections by teachers are already applied. */
export function normalized(src: Imported): Map<string, string> {
  const out = new Map<string, string>();
  const groups = digest(src);
  for (const g of groups) {
    out.set(`${g.name}.json`, JSON.stringify({
      grade: src.grade, chapter: g.chapter, chapter_title: g.sections[0].chapter_title, lesson: g.lesson, title: g.title,
      source: { file: src.file, sha256: src.sha256 },
      sections: g.sections.map((s) => ({
        kind: s.kind, title: s.title, page: s.page, at: [s.at_from, s.at_to], status: s.published ? "published" : s.status,
        text: s.blocks.map((b) => blockText(b, s.fixes)).join("\n").trim(), ...(s.items.length && { items: s.items }),
      })),
      ...(g.sheets.length && {
        exercises: g.sheets.flatMap((w) => w.pairs.map((p) => ({
          no: p.exercise.no, text: p.exercise.intro,
          ...(p.exercise.parts.length && { parts: p.exercise.parts.map((x, i) => ({ ...x, ...(p.parts.length && { answer: p.parts[i] }) })) }),
          ...(!p.parts.length && { answer: p.answer || null }), key: w.row ? { label: w.row.label, at: w.row.at } : null,
        }))),
      }),
      ...(g.flags.length && { flags: g.flags.map(({ code, level, at, detail }) => ({ code, level, at, detail })) }),
    }, null, 1));
  }
  out.set("index.md", [
    `# ${src.file}`, "", `Grade ${src.grade}. sha256 ${src.sha256}`, "", "| File | Title | Sections | Exercises (answered) | Errors | Warnings |", "| --- | --- | --- | --- | --- | --- |",
    ...groups.map((g) => {
      const pairs = g.sheets.flatMap((w) => w.pairs);
      const n = (l: string) => g.flags.filter((f) => f.level === l).length;
      return `| ${g.name}.json | ${g.title.replaceAll("|", "/")} | ${[...new Set(g.sections.map((s) => s.kind))].join(", ")} | ${pairs.length ? `${pairs.length} (${pairs.filter((p) => p.state !== "none").length})` : ""} | ${n("error") || ""} | ${n("warn") || ""} |`;
    }), "",
  ].join("\n"));
  return out;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A page a teacher can open or print. `math` turns $TeX$ into HTML; `link` gives the review address, when there is one. */
export function report(src: Imported, math: (s: string) => string, link: (section: string) => string | null, date: string): string {
  const groups = digest(src);
  const loose = src.flags.filter((f) => !f.section_id && f.code !== "missing_section");
  const chapterGaps = src.flags.filter((f) => !f.section_id && f.code === "missing_section" && f.detail.endsWith("||answer_key")).map((f) => Number(f.detail.split("|")[0])).sort((a, b) => a - b);
  const all = (l: string) => src.flags.filter((f) => f.level === l && f.section_id).length;
  const lessons = groups.filter((g) => g.lesson);
  const sheets = lessons.filter((g) => g.sheets.length);
  const gaps = LESSON_KINDS.map((k) => [k, lessons.filter((g) => g.missing.includes(k)).map((g) => g.lesson)] as const).filter(([, no]) => no.length);
  const item = (f: StoredFlag) => {
    const s = src.sections.find((x) => x.id === f.section_id);
    const x = flagText(f, vi);
    const url = s && link(s.id);
    const where = [s && KIND_LABEL[s.kind][0], s?.page && `trang ${s.page}`, place(f.at, vi)].filter(Boolean).join(", ");
    return `<li><strong>${esc(x.title)}</strong>${x.detail ? `: ${math(x.detail)}` : ""} <span class="at">(${url ? `<a href="${esc(url)}">${esc(where)}</a>` : esc(where)})</span></li>`;
  };
  const list = (level: string) => groups.flatMap((g) => {
    const own = g.flags.filter((f) => f.level === level);
    return own.length ? [`<h3>${esc(g.title || "Chưa xác định chương")}</h3><ul>${own.map(item).join("")}</ul>`] : [];
  }).join("");
  const nos = (g: Group) => {
    const none = g.sheets.flatMap((w) => w.pairs).filter((p) => p.state === "none").map((p) => `Ex ${p.exercise.no}`);
    const whole = g.sheets.flatMap((w) => w.pairs).filter((p) => p.state === "whole").map((p) => `Ex ${p.exercise.no}`);
    return `<td>${none.join(", ") || "Đủ"}</td><td>${whole.join(", ")}</td>`;
  };
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Báo cáo kiểm duyệt: ${esc(src.file)}</title>
<style>body{font:16px/1.55 system-ui,sans-serif;color:#0b2150;max-width:62rem;margin:2rem auto;padding:0 1rem}h2{margin-top:2.2rem;border-bottom:3px solid #f7b81c;padding-bottom:.3rem}h3{margin:1.2rem 0 .3rem;font-size:1rem}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9d3e6;padding:.35rem .6rem;text-align:left;vertical-align:top}th{background:#f2f5fa}li{margin:.25rem 0;overflow-wrap:anywhere}.at{color:#51608a}.scroll{overflow-x:auto}</style>
<h1>Báo cáo kiểm duyệt: ${esc(src.file)}</h1>
<p>Lớp ${src.grade}. Lập ngày ${esc(date)}. ${lessons.length} bài, ${src.sections.length} mục, <strong>${all("error")} lỗi</strong> và ${all("warn")} cảnh báo chưa xử lý.</p>
<p>Lỗi phải được xử lý trước khi duyệt mục. Cảnh báo là chỗ máy nghi ngờ, thầy cô quyết định. Bản gốc chưa bị sửa ở chỗ nào.</p>
<h2>1. Lỗi cần xử lý</h2>${list("error") || "<p>Không có lỗi.</p>"}
<h2>2. Mục còn thiếu</h2>${chapterGaps.length ? `<p>Chương không có đáp án: ${chapterGaps.join(", ")}.</p>` : ""}
${gaps.length ? `<ul>${gaps.map(([k, no]) => `<li><strong>${KIND_LABEL[k][0]}</strong>: ${no.length === lessons.length ? "không bài nào có" : `Bài ${no.join(", ")}`}</li>`).join("")}</ul>` : "<p>Mọi bài đều đủ mục.</p>"}
<h2>3. Phiếu bài tập và đáp án</h2><div class="scroll"><table><tr><th>Bài</th><th>Dòng đáp án được nối</th><th>Bài tập thiếu đáp án</th><th>Đáp án không chia theo từng ý</th></tr>
${sheets.map((g) => `<tr><td>${esc(g.title)}</td>${g.sheets.some((w) => w.row) ? `<td>${g.sheets.map((w) => esc(w.row?.label ?? "")).join("<br>")}</td>${nos(g)}` : `<td colspan="3"><strong>Chưa nối được đáp án</strong> (${g.sheets.flatMap((w) => w.pairs).length} bài tập)</td>`}</tr>`).join("")}</table></div>
<h2>4. Cảnh báo</h2>${loose.length ? `<h3>Cả tài liệu</h3><ul>${loose.map(item).join("")}</ul>` : ""}${list("warn") || (loose.length ? "" : "<p>Không có cảnh báo.</p>")}
</html>`;
}
