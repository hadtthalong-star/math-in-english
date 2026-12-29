import katex from "katex";
import { keyFor, keyRows, pairUp } from "../lesson/source";
import { answerClash, falseEquality, hasGap } from "./formula";
import { grid, blank, blockText, cellText, norm, paras, paraText, type Fixes } from "./text";
import type { Block, Doc, Flag, FlagCode, Item, Kind, Section, Table } from "./types";

type Lesson = { no: number; title: string; chapter: Chapter; page: number };
type Chapter = { no: number; title: string; page: number };
type Part = "study" | "plan" | "segment" | "project";
export type Outcome = {
  sections: Section[];
  /** Problems that belong to the whole file, such as a missing answer key. */
  flags: Flag[];
  /** Blocks not stored in a section: `heads` became titles, `dropped` is the cover, contents list and blank lines. */
  heads: Block[];
  dropped: Block[];
  cover: string;
  grade: number | null;
};

const PART: [RegExp, Part][] = [[/mini\s*project/i, "project"], [/segment/i, "segment"], [/lesson\s+plan/i, "plan"], [/vocabulary|worksheet/i, "study"]];
const SUB: [RegExp, Kind][] = [
  [/^(\d+\.\s*)?key vocabulary$/i, "vocabulary"],
  [/^(\d+\.\s*)?how to read (the )?(mathematical notations?|symbols of this lesson)$/i, "notation"],
  [/^(\d+\.\s*)?useful mathematical expressions?$/i, "expressions"],
  [/^(\d+\.\s*)?(worked examples?|lead-in example)( [–-] .{1,90})?$/i, "worked_examples"],
  [/^(\d+\.\s*)?worksheet( [–-] .{1,60})?$/i, "worksheet"],
  [/^(\d+\.\s*)?useful language$/i, "useful_language"],
];
const EXPECTED: Kind[] = ["objective", "vocabulary", "notation", "expressions", "worked_examples", "worksheet"];
const EXERCISE = /^\s*(?:exercise|question)\s*(\d+)/i;
const line = (s: string) => s.replace(/\s+/g, " ").trim();
/** Two titles are the same lesson when most of their words agree. */
const alike = (a: string, b: string) => {
  const [x, y] = [a, b].map((s) => new Set(norm(s).split(" ").filter((w) => w.length > 2 && !["the", "and", "with", "lesson"].includes(w)).map((w) => w.replace(/s$/, ""))));
  const hit = [...x].filter((w) => y.has(w)).length;
  return x.size && y.size ? hit / Math.min(x.size, y.size) : 0;
};

/** Sorts the blocks of a file into Grade -> Chapter -> Lesson -> section, following the four sample files. */
export function classify(doc: Doc, fileName = ""): Outcome {
  const sections: Section[] = [];
  const loose: Flag[] = [];
  const dropped: Block[] = [];
  const heads: Block[] = [];
  const lessons: Lesson[] = [];
  const chapters: Chapter[] = [];
  /** Page of every line of the contents list. A lesson and its lesson plan may share a title, so the first and last are kept. */
  const contents = new Map<string, number[]>();
  let part: Part | null = null;
  let chapter: Chapter | null = null;
  let lesson: Lesson | null = null;
  let current: Section | null = null;
  /** Blocks after a page break in the project part: they may belong to the next project. */
  let held: Block[] | null = null;
  let page = 1;

  const open = (kind: Kind, title: string, at: string, own: { chapter?: Chapter | null; lesson?: Lesson | null } = {}): Section => {
    const ch = own.chapter === undefined ? chapter : own.chapter;
    const le = own.lesson === undefined ? lesson : own.lesson;
    const s: Section = {
      kind, title, chapter_no: ch?.no ?? null, chapter_title: ch?.title ?? "", lesson_no: le?.no ?? null, lesson_title: le?.title ?? "",
      at_from: at, at_to: at, page, blocks: [], items: [], flags: [],
    };
    sections.push(s);
    return s;
  };
  const add = (b: Block) => {
    if (!current) {
      if (blank(b)) return void dropped.push(b);
      current = open("other", "", b.at);
      current.flags.push({ code: "unclassified", level: "error", at: b.at, detail: line(blockText(b)).slice(0, 80) });
    }
    if (blank(b) && !current.blocks.length) return void dropped.push(b);
    current.blocks.push(b);
    current.at_to = b.at;
  };
  const pageOf = (title: string, fallback: number) => contents.get(norm(title))?.at(part === "study" ? 0 : -1) ?? fallback;

  doc.blocks.forEach((b, i) => {
    const text = b.k === "p" ? line(paraText(b)) : "";
    const h = b.k === "p" ? b.h : undefined;
    if (doc.pages.length) page = doc.pages[i];

    if (h === 1 && text) {
      const next = PART.find(([re]) => re.test(text))?.[1];
      if (next) {
        part = next; chapter = lesson = null; current = null; held = null;
        heads.push(b);
        return;
      }
    }
    if (!part) {
      const entry = b.k === "p" && paraText(b).match(/^\s*(\S[\s\S]*?)\s*\t\s*(\d{1,3})\s*$/);
      if (entry) contents.set(norm(entry[1]), [...(contents.get(norm(entry[1])) ?? []), Number(entry[2])]);
      dropped.push(b);
      return;
    }
    if (h && !text) {
      if (part === "project") held ??= [];
      dropped.push(b);
      return;
    }
    if (b.k === "t") {
      if (part === "study" && chapter && !lesson && current?.kind !== "answer_key" && isObjectives(b)) { heads.push(b); return objectives(b); }
      return held ? void held.push(b) : add(b);
    }

    if (part === "study") {
      const ch = h && text.match(/^chapter\s*(\d+)\s*[:.–-]?\s*(.*)$/i);
      if (ch) {
        page = pageOf(text, page);
        chapter = { no: Number(ch[1]), title: ch[2], page };
        chapters.push(chapter); lesson = null; current = null;
        heads.push(b);
        return;
      }
      const le = h && text.match(/^lesson\s*(\d+)\s*[:.–-]?\s*(.*)$/i);
      if (le) {
        page = pageOf(text, page);
        lesson = { no: Number(le[1]), title: le[2], chapter: chapter ?? { no: 0, title: "", page }, page };
        lessons.push(lesson); current = null;
        heads.push(b);
        return;
      }
      // Long titles continue on a line of their own.
      if (!current && (lesson ?? chapter) && text && text.length < 80 && !/[.?!:]$/.test(text) && !SUB.some(([re]) => re.test(text))) {
        const target = (lesson ?? chapter)!;
        target.title = `${target.title} ${text}`;
        heads.push(b);
        return;
      }
      if (lesson && !current && /^learning objectives?\b/i.test(text)) {
        open("objective", lesson.title, b.at).blocks.push(b);
        return;
      }
      if (/^(answer )?keys?$/i.test(text)) {
        lesson = null;
        current = open("answer_key", text, b.at);
        heads.push(b);
        return;
      }
      const clean = line(b.runs.map((r) => (r.t === "x" ? r.s : r.t === "br" ? " " : "")).join("")).replace(/[:.]$/, "");
      const sub = lesson && SUB.find(([re]) => re.test(clean))?.[1];
      if (sub) {
        const twin = sections.find((s) => s.kind === sub && s.lesson_no === lesson!.no && s.chapter_no === chapter?.no);
        // A worksheet may hold several language boxes; any other repeat is worth a look.
        if (twin && sub !== "useful_language") twin.flags.push({ code: "duplicate", level: "warn", at: b.at, detail: clean });
        current = twin ?? open(sub, clean, b.at);
        // Some headings share their paragraph with a picture; keep the paragraph so it is not lost.
        if (twin || b.runs.some((r) => r.t === "i" || r.t === "m")) add(b);
        else heads.push(b);
        return;
      }
      if (current?.kind === "useful_language" && EXERCISE.test(text)) {
        current = sections.find((s) => s.kind === "worksheet" && s.lesson_no === lesson?.no && s.chapter_no === chapter?.no) ?? null;
      }
      return add(b);
    }

    if (part === "plan" && h) {
      heads.push(b);
      page = pageOf(text, page);
      const m = text.match(/^lesson\s*(\d+)\s*[:.–-]?\s*(.*)$/i);
      const hit = m ? lessons.find((l) => l.no === Number(m[1])) : undefined;
      current = open("lesson_plan", m?.[2] || text, b.at, { chapter: hit?.chapter ?? null, lesson: hit ?? null });
      if (!hit) current.flags.push({ code: "lesson_unknown", level: "error", at: b.at, detail: text });
      else if (alike(hit.title, m![2]) < 0.5) current.flags.push({ code: "title_mismatch", level: "error", at: b.at, detail: `${text} ≠ ${hit.no}. ${hit.title}` });
      return;
    }
    if (part === "segment" && h) {
      heads.push(b);
      page = pageOf(text, page);
      const m = text.match(/^chapter\s*(\d+)\s*[:–-]?\s*(?:lesson\s*(\d+)?\s*[:.–-]?\s*)?(.*)$/i);
      const ch = m ? (chapters.find((c) => c.no === Number(m[1])) ?? null) : null;
      const inside = lessons.filter((l) => l.chapter === ch);
      const [head, ...tail] = paraText(b).trim().split("\n").map(line).filter(Boolean);
      const name = m?.[3] || text;
      const stated = m?.[2] ? Number(m[2]) : undefined;
      const exact = inside.find((l) => l.no === stated);
      const guess = [...inside].sort((p, q) => alike(q.title, name) - alike(p.title, name))[0];
      const hit = exact && alike(exact.title, name) >= 0.5 ? exact : guess && alike(guess.title, name) >= 0.6 ? guess : (exact ?? null);
      current = open("segment_plan", tail.join(" ") || name || head, b.at, { chapter: ch, lesson: hit });
      if (!ch) current.flags.push({ code: "chapter_unknown", level: "error", at: b.at, detail: text });
      if (!hit) current.flags.push({ code: "lesson_unknown", level: "error", at: b.at, detail: text });
      else if (hit !== exact) current.flags.push({ code: "title_mismatch", level: "warn", at: b.at, detail: `${text} → ${hit.no}. ${hit.title}` });
      return;
    }
    if (part === "project") {
      const m = text.match(/^mini\s*project\s*:?\s*(.*)$/i);
      const isTitle = m && (h || /^mini\s*project\s*:/i.test(text)) && text.length < 220;
      if (isTitle) {
        heads.push(b);
        const cut = m[1].match(/^(.*?)\s*chapter\s*(\d+)\s*[:.–-]?\s*(.*)$/i);
        const title = cut ? cut[1] || cut[3] : m[1];
        // "MINI PROJECT CHAPTER 6:" followed by the real title on its own line.
        if (current?.kind === "mini_project" && !current.title && title && current.blocks.every(blank)) { current.title = title; return; }
        // Not in the contents list: no page is better than the page of the project before it.
        page = doc.pages.length ? page : pageOf(text, 0);
        const no = cut ? Number(cut[2]) : undefined;
        current = open("mini_project", title, b.at, { chapter: chapters.find((c) => c.no === no) ?? null, lesson: null });
        const early = held ?? [];
        held = null;
        early.forEach(add);
        return;
      }
      if (h) page = pageOf(text, page);
      if (held) {
        held.push(b);
        // A long stretch without a new title is simply the rest of the current project.
        if (held.filter((x) => !blank(x)).length > 3) { const rest = held; held = null; rest.forEach(add); }
        return;
      }
      if (current?.kind === "mini_project" && current.chapter_no === null) {
        const c = text.match(/^chapter\s*(\d+)\b/i);
        const hit = c && chapters.find((x) => x.no === Number(c[1]));
        if (hit) { current.chapter_no = hit.no; current.chapter_title = hit.title; }
      }
    }
    add(b);
  });
  (held as Block[] | null)?.forEach(add);

  /** One row of the chapter table = the objective of one lesson. */
  function objectives(t: Table) {
    const wide = t.rows[0].length > 2;
    const ch = chapter!;
    t.rows.slice(1).forEach((row, i) => {
      const label = line(cellText(row[row.length - 2]));
      const no = Number((wide ? cellText(row[0]) : label).match(/^\s*(\d+)/)?.[1]) || null;
      const s = open("objective", label.replace(/^\d+\.\s*/, ""), `${t.at}.r${i + 2}`, { chapter: ch, lesson: null });
      s.blocks = row[row.length - 1].blocks;
      s.at_to = s.at_from;
      s.lesson_no = no;
      s.items = [{ order: i }];
    });
  }

  finishObjectives(sections, chapters, lessons);
  for (const s of sections) s.chapter_title = chapters.find((c) => c.no === s.chapter_no)?.title ?? s.chapter_title;
  for (const s of sections) {
    while (s.blocks.length && blank(s.blocks[s.blocks.length - 1])) dropped.push(s.blocks.pop()!);
    if (s.kind === "mini_project" && s.chapter_no === null) s.flags.push({ code: "chapter_unknown", level: "error", at: s.at_from, detail: s.title });
    s.items = itemsOf(s.kind, s.blocks);
    s.flags.push(...contentFlags(s));
  }
  attach(doc.flags, sections, loose);
  for (const l of lessons) {
    const have = sections.filter((s) => s.lesson_no === l.no && s.chapter_no === l.chapter.no);
    for (const k of EXPECTED) if (!have.some((s) => s.kind === k)) loose.push({ code: "missing_section", level: "warn", at: "", detail: `${l.chapter.no}|${l.no}|${k}` });
  }
  homeKeys(sections, chapters, lessons);
  for (const c of chapters) {
    const key = sections.find((s) => s.kind === "answer_key" && s.chapter_no === c.no);
    if (!key) loose.push({ code: "missing_section", level: "warn", at: "", detail: `${c.no}||answer_key` });
    else checkKey(key, sections.filter((s) => s.kind === "worksheet" && s.chapter_no === c.no));
  }
  const firstPart = doc.blocks.findIndex((b) => b.k === "p" && b.h === 1 && !blank(b));
  const cover = doc.blocks.slice(0, Math.max(0, firstPart)).map((b) => line(blockText(b))).filter((x) => x && !/\d$/.test(x.replace(/20\d\d$/, ""))).slice(0, 12).join("\n").slice(0, 1000);
  const stated = `${doc.blocks.slice(0, 30).map((b) => blockText(b)).join(" ")} ${fileName}`.match(/(?:khối|lớp|grade)[\s_:–-]*([6-9])\b/i);
  return { sections, flags: loose, heads, dropped, cover, grade: stated ? Number(stated[1]) : null };
}

const isObjectives = (t: Table) => /^lessons?$/i.test(line(cellText(t.rows[0]?.at(-2)))) && /^objectives?/i.test(line(cellText(t.rows[0]?.at(-1))));

function finishObjectives(sections: Section[], chapters: Chapter[], lessons: Lesson[]) {
  for (const c of chapters) {
    const own = lessons.filter((l) => l.chapter === c);
    const rows = sections.filter((s) => s.kind === "objective" && s.chapter_no === c.no);
    rows.forEach((s, i) => {
      const label = s.title;
      const stated = s.lesson_no;
      const best = [...own].sort((a, b) => alike(b.title, label) - alike(a.title, label))[0];
      const hit = own.find((l) => l.no === stated && alike(l.title, label) >= 0.5) ?? (best && alike(best.title, label) >= 0.5 ? best : (own.find((l) => l.no === stated) ?? (rows.length === own.length ? own[i] : undefined)));
      s.lesson_no = hit?.no ?? null;
      s.lesson_title = hit?.title ?? "";
      s.page = hit?.chapter.page ?? s.page;
      if (!hit) s.flags.push({ code: "lesson_unknown", level: "error", at: s.at_from, detail: label });
      else if (alike(hit.title, label) < 0.5 || (stated && stated !== hit.no)) s.flags.push({ code: "title_mismatch", level: "warn", at: s.at_from, detail: `${stated ?? ""} ${label} → ${hit.no}. ${hit.title}`.trim() });
    });
  }
}

/** Reader flags carry a position; hand each to the section that holds it. */
function attach(flags: Flag[], sections: Section[], loose: Flag[]) {
  const owner = new Map<string, Section>();
  for (const s of sections) for (const p of paras(s.blocks)) owner.set(p.at, s);
  for (const f of flags) (owner.get(f.at)?.flags ?? loose).push(f);
}

const HEAD = {
  en: /^(english|term|word)s?$/i,
  vi: /^(vietnamese|tiếng việt|nghĩa)$/i,
  ex: /^(example|model)( sentence)?s?$/i,
  notation: /^((mathematical )?(notation|statement)s?|symbols?( \/ expression)?|expressions?)$/i,
  read: /^(read as|how to (say|read).*)$/i,
};
const headOf = (t: Table) => t.rows[0]?.map((c) => line(cellText(c)).replace(/[*:]/g, "")) ?? [];

/** Structured rows of a section. Recomputed after a correction, while the original blocks stay as they are. */
export function itemsOf(kind: Kind, blocks: Block[], fixes?: Fixes): Item[] {
  const tables = blocks.filter((b): b is Table => b.k === "t");
  const rows = (cols: Record<string, RegExp>, need: string[]) => {
    const out: Item[] = [];
    let map: Record<string, number> | null = null;
    for (const t of tables) {
      const head = headOf(t);
      const found = Object.fromEntries(Object.entries(cols).map(([k, re]) => [k, head.findIndex((h) => re.test(h))]).filter(([, i]) => (i as number) >= 0)) as Record<string, number>;
      const isHead = need.every((k) => k in found);
      // A table that runs onto the next page comes back without its header row.
      const goesOn: boolean = !isHead && map !== null && head.length === Object.keys(map).length && tables.indexOf(t) > 0;
      if (!isHead && !goesOn) continue;
      if (isHead) map = found;
      for (const r of grid(t).slice(isHead ? 1 : 0)) {
        const item = Object.fromEntries(Object.entries(map!).map(([k, i]) => [k, cellText(r[i], fixes)]));
        if (Object.values(item).some(Boolean)) out.push({ ...item, at: r[0]?.blocks[0]?.at ?? t.at });
      }
    }
    return out;
  };
  if (kind === "vocabulary") return rows({ en: HEAD.en, vi: HEAD.vi, ex: HEAD.ex }, ["en", "vi"]);
  if (kind === "notation") return rows({ notation: HEAD.notation, read: HEAD.read, ex: HEAD.ex }, ["notation", "read"]);
  if (kind === "expressions" || kind === "useful_language") {
    const pairs = rows({ en: HEAD.en, vi: HEAD.vi }, ["en", "vi"]);
    if (pairs.length) return pairs;
    return blocks.flatMap((b) => (b.k === "p" ? paraText(b, fixes).split("\n").map((s) => ({ en: s.replace(/^\s*[-–•·]\s*/, "").trim(), at: b.at })) : [])).filter((x) => x.en);
  }
  if (kind === "worksheet") return blocks.flatMap((b) => { const m = b.k === "p" && paraText(b, fixes).match(EXERCISE); return m ? [{ no: Number(m[1]), at: b.at }] : []; });
  if (kind === "worked_examples") return blocks.flatMap((b) => { const m = b.k === "p" && paraText(b, fixes).match(/^\s*(?:example\s*(\d+)|(\d+)\.\s)/i); return m ? [{ no: Number(m[1] ?? m[2]), at: b.at }] : []; });
  if (kind === "answer_key") {
    return tables.flatMap((t) => t.rows.slice(1).map((r) => {
      const label = r.length > 2 ? `${cellText(r[0])}. ${cellText(r[1])}` : cellText(r[0]);
      return { lesson: line(label), answered: [...cellText(r.at(-1), fixes).matchAll(/\bEx(?:ercise)?\.?\s*(\d+)/gi)].map((m) => m[1]).join(","), at: r[0]?.blocks[0]?.at ?? t.at };
    }));
  }
  if (kind === "mini_project") {
    return tables.filter((t) => /^criteri/i.test(headOf(t)[0] ?? "")).flatMap((t) => t.rows.slice(1).map((r) => ({ en: line(cellText(r[0], fixes)), max: Number(cellText(r.at(-1), fixes).match(/\d+/)?.[0] ?? 0) })))
      .filter((x) => x.en && x.max > 0 && !/^total/i.test(x.en));
  }
  return [];
}

const keyLesson = (label: string, lessons: Lesson[]) => {
  const no = Number(label.match(/^\d+/)?.[0]);
  const name = label.replace(/^\d+\.?\s*/, "");
  const same = lessons.find((l) => l.no === no);
  return same ?? [...lessons].sort((a, b) => alike(b.title, name) - alike(a.title, name)).find((l) => alike(l.title, name) >= 0.6);
};
/** An answer table can stand in the wrong chapter. Its rows say which lessons it is for. */
function homeKeys(sections: Section[], chapters: Chapter[], lessons: Lesson[]) {
  for (const key of sections.filter((s) => s.kind === "answer_key")) {
    const own = lessons.filter((l) => l.chapter.no === key.chapter_no);
    if (!key.items.length || key.items.some((x) => keyLesson(String(x.lesson), own))) continue;
    const votes = key.items.map((x) => keyLesson(String(x.lesson), lessons)?.chapter);
    const home = chapters.find((c) => votes.filter((v) => v === c).length > votes.length / 2);
    if (!home) continue;
    key.flags.push({ code: "title_mismatch", level: "warn", at: key.at_from, detail: `Chapter ${key.chapter_no} → Chapter ${home.no}` });
    key.chapter_no = home.no;
    key.chapter_title = home.title;
  }
}

/** Joins every worksheet to its own row of the answer key, then compares the two exercise by exercise. */
function checkKey(key: Section, worksheets: Section[]) {
  const rows = keyRows(key.blocks, {});
  for (const w of worksheets) {
    const name = `${w.lesson_no}. ${w.lesson_title}`;
    const flag = (code: FlagCode, level: Flag["level"], at: string, detail: string) => key.flags.push({ code, level, at, detail: detail.slice(0, 300) });
    const row = keyFor(rows, w.lesson_no ?? 0, w.lesson_title);
    if (!row) { flag("key_missing", "warn", key.at_from, name); continue; }
    w.link = { key, at: row.at };
    const no = Number(row.label.match(/^\d+/)?.[0]);
    if (no && no !== w.lesson_no) flag("title_mismatch", "warn", row.at, `${row.label} → ${name}`);
    const pairs = pairUp(w.blocks, {}, row);
    const missing = pairs.filter((p) => p.state === "none");
    if (missing.length) flag("key_missing", "warn", row.at, `${name}: ${missing.map((p) => `Ex ${p.exercise.no}`).join(", ")}`);
    for (const { exercise: e, answer, parts } of pairs) {
      const asked = parts.length ? e.parts.map((p, i) => [p.text, parts[i], ` ${p.label})`]) : e.parts.length ? [] : [[e.intro, answer, ""]];
      for (const [prompt, reply, label] of asked) {
        const clash = answerClash(prompt, reply);
        if (clash) flag("answer_clash", "error", row.at, `${name}, Ex ${e.no}${label}: $${clash.replace(": ", "$: $")}$`);
      }
    }
  }
}

/** Checks on the text itself. Nothing is changed; the reviewer decides. */
function contentFlags(s: Section): Flag[] {
  const out: Flag[] = [];
  const flag = (code: FlagCode, level: Flag["level"], at: string, detail: string) => out.push({ code, level, at, detail: detail.slice(0, 160) });
  for (const p of paras(s.blocks)) {
    const words = p.runs.map((r) => (r.t === "x" && !r.v ? r.s : r.t === "x" ? `^${r.s}` : " ")).join("");
    const raw = words.match(/\\[a-zA-Z]+.{0,20}|[a-zA-Z0-9)]\^[({]?[a-zA-Z0-9]+/);
    if (raw && (raw[0].startsWith("\\") || p.runs.some((r) => r.t === "x" && /[a-zA-Z0-9)]\^/.test(r.s)))) flag("raw_latex", "error", p.at, raw[0]);
    const odd = words.match(/[\ufffd\ue000-\uf8ff]/);
    if (odd) flag("odd_char", "error", p.at, words.trim());
    const unit = words.match(/\d\s*(?:mm|cm|dm|km|m)[23](?![\d.,]*\d|\w)/);
    if (unit) flag("unit_power", "warn", p.at, unit[0]);
    for (const r of p.runs) if (r.t === "m") {
      try { katex.renderToString(r.tex, { throwOnError: true, strict: "ignore" }); } catch { flag("math_render", "error", p.at, r.tex); }
      if (hasGap(r.tex)) flag("math_gap", "warn", p.at, r.tex);
      const wrong = ["worked_examples", "answer_key"].includes(s.kind) && !/remainder/i.test(words) && falseEquality(r.tex);
      if (wrong) flag("false_equality", "warn", p.at, `$${wrong}$`);
      if (/\\backslash/.test(r.tex)) flag("raw_latex", "error", p.at, r.tex);
      if (/^\\\{[^\\]*=.*(\\ )+.*=/.test(r.tex)) flag("system_line", "error", p.at, r.tex);
    }
  }
  if (s.kind === "vocabulary") for (const x of s.items) {
    if (x.en && !x.vi) flag("missing_meaning", "error", String(x.at), String(x.en));
    if (x.en && !x.ex) flag("missing_example", "warn", String(x.at), String(x.en));
  }
  if (["vocabulary", "notation"].includes(s.kind) && !s.items.length) flag("no_items", "error", s.at_from, s.title);
  if (s.kind === "answer_key" && !s.items.length) flag("no_items", "error", s.at_from, s.title);
  if (s.kind === "segment_plan") for (const b of s.blocks) if (b.k === "t" && !/activit/i.test(headOf(b)[0] ?? "")) flag("odd_header", "error", b.at, headOf(b).join(" | "));
  if (!s.blocks.length) flag("no_items", "error", s.at_from, s.title);
  return out;
}
