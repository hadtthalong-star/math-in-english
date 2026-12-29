import { unzipSync } from "fflate";
import { ommlToTex } from "./omml";
import type { Block, Cell, Doc, Flag, Para, Run } from "./types";
import { wmfToSvg } from "./wmf";
import { find, findAll, kid, kids, parseXml, type Node } from "./xml";

const MAX_UNZIPPED = 200 * 1024 * 1024;
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif" };
const EMU = 9525;

/** Reads the parts of the Word file that hold content. Throws BAD_FILE for anything that is not a Word document. */
export function readDocx(file: Uint8Array): Doc {
  let total = 0;
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(file, {
      filter: (f) => {
        if (!/^word\/(document|styles|numbering)\.xml$|^word\/_rels\/document\.xml\.rels$|^word\/media\//.test(f.name)) return false;
        total += f.originalSize;
        if (total > MAX_UNZIPPED) throw new Error("BAD_FILE");
        return true;
      },
    });
  } catch {
    throw new Error("BAD_FILE");
  }
  if (!zip["word/document.xml"]) throw new Error("BAD_FILE");
  const read = (name: string) => (zip[name] ? new TextDecoder().decode(zip[name]) : "");
  const xml = read("word/document.xml");
  const body = kid(kid(parseXml(xml), "w:document"), "w:body");
  if (!body) throw new Error("BAD_FILE");
  const rels = new Map<string, string>();
  for (const r of kid(parseXml(read("word/_rels/document.xml.rels")), "Relationships")?.c ?? []) rels.set(r.a.Id, r.a.Target);
  const heading = headingStyles(read("word/styles.xml"));
  const marker = numbering(read("word/numbering.xml"));

  const flags: Flag[] = [];
  const media: Doc["media"] = new Map();
  const drawn = new Map<string, { text: string } | null>();

  /** Registers a picture and returns its stored name, or null when it cannot be shown. */
  const picture = (rel: string | undefined): { name: string; text?: string } | null => {
    const target = (rel && rels.get(rel)) || "";
    const file = target.replace(/^.*\//, "");
    const data = zip[`word/media/${file}`];
    const ext = file.split(".").pop()!.toLowerCase();
    if (!data) return null;
    if (MIME[ext]) {
      media.set(file, { data, mime: MIME[ext] });
      return { name: file };
    }
    if (ext !== "wmf") return null;
    const name = file.replace(/wmf$/i, "svg");
    if (!drawn.has(file)) {
      const r = wmfToSvg(data);
      drawn.set(file, r && { text: r.text });
      if (r) media.set(name, { data: new TextEncoder().encode(r.svg), mime: "image/svg+xml" });
    }
    const hit = drawn.get(file);
    return hit ? { name, text: hit.text } : null;
  };

  const paragraph = (p: Node, at: string): Block[] => {
    const runs: Run[] = [];
    const extra: Block[] = [];
    const flag = (code: Flag["code"], level: Flag["level"], detail = "") => flags.push({ code, level, at, detail });
    const push = (r: Run) => {
      const last = runs[runs.length - 1];
      if (r.t === "x" && last?.t === "x" && last.b === r.b && last.i === r.i && last.u === r.u && last.v === r.v) last.s += r.s;
      else runs.push(r);
    };
    const boxes = (n: Node) => {
      for (const box of findAll(n, "w:txbxContent")) {
        flag("textbox", "warn");
        extra.push(...blocks(box, `${at}.box${extra.length + 1}.`));
      }
    };
    const math = (n: Node, display: boolean) => {
      const bad = new Set<string>();
      const tex = ommlToTex(n, bad);
      if (bad.size) flag("math_convert", "error", [...bad].join(", "));
      if (tex) push({ t: "m", tex, src: xml.slice(n.from, n.to), ...(display && { d: 1 as const }) });
    };
    const drawing = (n: Node) => {
      const blips = findAll(n, "a:blip");
      const ext = find(n, "wp:extent");
      const alt = find(n, "wp:docPr")?.a.descr?.trim();
      for (const b of blips) {
        const pic = picture(b.a["r:embed"]);
        if (!pic) { flag("image_missing", "error", rels.get(b.a["r:embed"]) ?? ""); continue; }
        const rect = find(n, "a:srcRect")?.a;
        const crop = (["l", "t", "r", "b"].map((k) => Number(rect?.[k] ?? 0) / 100000)) as [number, number, number, number];
        push({
          t: "i", name: pic.name, w: Math.round(Number(ext?.a.cx ?? 0) / EMU), h: Math.round(Number(ext?.a.cy ?? 0) / EMU),
          // Word sometimes stores a file name or address here instead of a description.
          ...(alt && !/[\\/]|\.\w{3,4}$/.test(alt) && { alt }),
          ...(crop.some((x) => x > 0) && blips.length === 1 && { crop: crop.map((x) => Math.max(0, x)) as typeof crop }),
        });
      }
      const text = find(n, "w:txbxContent");
      if (text) boxes(n);
      else if (!blips.length) flag("shape", "error");
    };
    /** Old-style pictures, and formulas embedded by MathType. */
    const legacy = (n: Node) => {
      const img = find(n, "v:imagedata");
      if (img) {
        const pic = picture(img.a["r:id"]);
        const style = find(n, "v:shape")?.a.style ?? "";
        const px = (k: string) => Math.round(Number(style.match(new RegExp(`(?:^|;)${k}:([\\d.]+)pt`))?.[1] ?? 0) * (4 / 3));
        const prog = find(n, "o:OLEObject")?.a.ProgID;
        if (!pic) return flag("image_missing", "error", prog ?? "");
        push({ t: "i", name: pic.name, w: px("width"), h: px("height"), ...(pic.text !== undefined && { alt: pic.text }), ...(prog && { eq: 1 as const }) });
        if (prog) flag("ole_equation", "warn", pic.text);
      } else if (find(n, "w:txbxContent")) boxes(n);
      else if (find(n, "v:rect")?.a["o:hr"] !== "t") flag("shape", "error");
    };
    const inline = (n: Node) => {
      switch (n.n) {
        case "w:r": {
          const pr = kid(n, "w:rPr");
          const on = (name: string) => { const x = kid(pr, name); return x && !["0", "false", "none"].includes(x.a["w:val"] ?? "1") ? (1 as const) : undefined; };
          const v = kid(pr, "w:vertAlign")?.a["w:val"];
          const style = { ...(on("w:b") && { b: 1 as const }), ...(on("w:i") && { i: 1 as const }), ...(on("w:u") && { u: 1 as const }), ...(v === "superscript" ? { v: "sup" as const } : v === "subscript" ? { v: "sub" as const } : {}) };
          for (const c of n.c) {
            if (c.n === "w:t" && c.s) push({ t: "x", s: c.s, ...style });
            else if (c.n === "w:tab") push({ t: "x", s: "\t", ...style });
            else if (c.n === "w:noBreakHyphen") push({ t: "x", s: "\u2011", ...style });
            else if (c.n === "w:sym") push({ t: "x", s: String.fromCharCode(parseInt(c.a["w:char"], 16)), ...style });
            else if ((c.n === "w:br" && !["page", "column"].includes(c.a["w:type"] ?? "")) || c.n === "w:cr") runs.push({ t: "br" });
            else if (c.n === "w:delText") flag("deleted_text", "warn", c.s);
            else inline(c);
          }
          return;
        }
        case "m:oMath": return math(n, false);
        case "m:oMathPara": return kids(n, "m:oMath").forEach((m) => math(m, true));
        case "w:drawing": return drawing(n);
        case "w:object": case "w:pict": return legacy(n);
        case "mc:AlternateContent": {
          const pick = kid(n, "mc:Choice") ?? kid(n, "mc:Fallback");
          return pick?.c.forEach(inline);
        }
        case "w:hyperlink": case "w:ins": case "w:smartTag": case "w:sdt": case "w:sdtContent": case "w:fldSimple": case "w:customXml": case "w:del":
          return n.c.forEach(inline);
      }
    };
    p.c.forEach(inline);
    const pr = kid(p, "w:pPr");
    const h = heading.get(kid(pr, "w:pStyle")?.a["w:val"] ?? "");
    const num = marker(kid(pr, "w:numPr"));
    return [{ k: "p", at, runs, ...(h && { h }), ...num } satisfies Para, ...extra];
  };

  const table = (t: Node, at: string): Block => {
    const rows: Cell[][] = [];
    const open = new Map<number, Cell>();
    const flat = (n: Node, name: string): Node[] => n.c.flatMap((c) => (c.n === name ? [c] : ["w:sdt", "w:sdtContent", "w:ins", "w:customXml"].includes(c.n) ? flat(c, name) : []));
    flat(t, "w:tr").forEach((tr, r) => {
      const row: Cell[] = [];
      let col = 0;
      flat(tr, "w:tc").forEach((tc, c) => {
        const pr = kid(tc, "w:tcPr");
        const span = Number(kid(pr, "w:gridSpan")?.a["w:val"] ?? 1);
        const merge = kid(pr, "w:vMerge");
        const above = open.get(col);
        const content = blocks(tc, `${at}.r${r + 1}c${c + 1}.`);
        if (merge && merge.a["w:val"] !== "restart" && above && content.every((b) => b.k === "p" && !b.runs.length)) above.rs = (above.rs ?? 1) + 1;
        else {
          const cell: Cell = { blocks: content, ...(span > 1 && { cs: span }) };
          row.push(cell);
          if (merge) open.set(col, cell);
          else open.delete(col);
        }
        col += span;
      });
      rows.push(row);
    });
    return { k: "t", at, rows };
  };

  const blocks = (parent: Node, prefix: string): Block[] => {
    const out: Block[] = [];
    let i = 0;
    const walk = (n: Node) => {
      if (n.n === "w:p") out.push(...paragraph(n, `${prefix}${++i}`));
      else if (n.n === "w:tbl") out.push(table(n, `${prefix}${++i}`));
      else if (["w:sdt", "w:sdtContent", "w:customXml", "w:ins"].includes(n.n)) n.c.forEach(walk);
    };
    parent.c.forEach(walk);
    return out;
  };

  return { blocks: blocks(body, ""), pages: [], flags, media };
}

function headingStyles(xml: string) {
  const map = new Map<string, 1 | 2>();
  if (!xml) return map;
  for (const s of kids(kid(parseXml(xml), "w:styles"), "w:style")) {
    const level = kid(s, "w:name")?.a["w:val"]?.match(/^heading ([12])$/i)?.[1];
    if (level) map.set(s.a["w:styleId"], Number(level) as 1 | 2);
  }
  return map;
}

/** Word computes list numbers when it draws the page, so they are recomputed here. */
function numbering(xml: string): (numPr: Node | undefined) => { mark?: string; lvl?: number } {
  const root = xml ? kid(parseXml(xml), "w:numbering") : undefined;
  const levels = new Map<string, Node[]>();
  for (const a of kids(root, "w:abstractNum")) levels.set(a.a["w:abstractNumId"], kids(a, "w:lvl"));
  const lists = new Map<string, { abstract: string; start: Map<number, number> }>();
  for (const n of kids(root, "w:num")) {
    const start = new Map<number, number>();
    for (const o of kids(n, "w:lvlOverride")) {
      const s = kid(o, "w:startOverride")?.a["w:val"];
      if (s) start.set(Number(o.a["w:ilvl"]), Number(s));
    }
    lists.set(n.a["w:numId"], { abstract: kid(n, "w:abstractNumId")?.a["w:val"] ?? "", start });
  }
  const counts = new Map<string, number[]>();
  const started = new Set<string>();
  return (numPr) => {
    const id = kid(numPr, "w:numId")?.a["w:val"];
    const lvl = Number(kid(numPr, "w:ilvl")?.a["w:val"] ?? 0);
    const list = id ? lists.get(id) : undefined;
    const defs = list && levels.get(list.abstract);
    if (!list || !defs) return {};
    const def = (l: number) => defs.find((d) => d.a["w:ilvl"] === String(l));
    const fmt = (l: number) => kid(def(l), "w:numFmt")?.a["w:val"] ?? "decimal";
    const begin = (l: number) => list.start.get(l) ?? Number(kid(def(l), "w:start")?.a["w:val"] ?? 1);
    const n = counts.get(list.abstract) ?? [];
    counts.set(list.abstract, n);
    if (list.start.size && !started.has(id!)) n.length = 0;
    started.add(id!);
    n.length = Math.min(n.length, lvl + 1);
    for (let l = 0; l < lvl; l++) n[l] ??= begin(l);
    n[lvl] = n[lvl] === undefined ? begin(lvl) : n[lvl] + 1;
    if (fmt(lvl) === "bullet") return { mark: "•", lvl };
    if (fmt(lvl) === "none") return { lvl };
    const text = kid(def(lvl), "w:lvlText")?.a["w:val"] ?? "";
    return { mark: text.replace(/%(\d)/g, (_, d) => label(n[Number(d) - 1] ?? 1, fmt(Number(d) - 1))), lvl };
  };
}

function label(n: number, fmt: string): string {
  const letter = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.ceil(n / 26));
  if (fmt === "lowerLetter") return letter;
  if (fmt === "upperLetter") return letter.toUpperCase();
  if (/Roman/.test(fmt)) {
    let [out, left] = ["", n];
    for (const [v, s] of [[50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const) while (left >= v) { out += s; left -= v; }
    return fmt === "upperRoman" ? out.toUpperCase() : out;
  }
  return String(n);
}
