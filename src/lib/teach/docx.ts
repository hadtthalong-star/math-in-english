import { strToU8, zipSync } from "fflate";
import { parseInline } from "../mathtext";
import { esc, texToOmml } from "./omml";
import { IMAGE, splitImages } from "./plan";
import { answerText, optionTexts, type SheetQuestion } from "./slides";

export type Media = { data: Uint8Array; ext: "png" | "jpg" | "gif"; w: number; h: number };
export type Paper = { title: string; grade: number; sheet: string; intro: string; questions: SheetQuestion[]; both: boolean; key: boolean; draft: boolean; media: Map<string, Media> };

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const EMU = 9525, WIDE = 640;
type Style = { b?: boolean; i?: boolean; color?: string; size?: number };
const props = (s: Style) => `<w:rPr>${s.b ? "<w:b/>" : ""}${s.i ? "<w:i/>" : ""}${s.color ? `<w:color w:val="${s.color}"/>` : ""}${s.size ? `<w:sz w:val="${s.size}"/>` : ""}</w:rPr>`;
const run = (s: string, style: Style = {}) => `<w:r>${props(style)}${s.split("\t").map((x) => (x ? `<w:t xml:space="preserve">${esc(x)}</w:t>` : "")).join("<w:tab/>")}</w:r>`;
const inline = (text: string, style: Style = {}) => parseInline(text).map((p) => (p.kind === "math" ? (texToOmml(p.value) ?? run(`$${p.value}$`, style)) : run(p.value, { ...style, ...(p.kind === "bold" && { b: true }) }))).join("");
type Para = { keep?: boolean; left?: number; before?: number; tabs?: string; style?: string; center?: boolean };
const para = (xml: string, o: Para = {}) => `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ""}${o.keep ? "<w:keepNext/>" : ""}${o.tabs ? `<w:tabs>${o.tabs}</w:tabs>` : ""}${o.before ? `<w:spacing w:before="${o.before}"/>` : ""}${o.left ? `<w:ind w:left="${o.left}"/>` : ""}${o.center ? '<w:jc w:val="center"/>' : ""}</w:pPr>${xml}</w:p>`;
const RIGHT = 9638;
const dots = (at = RIGHT) => `<w:tab w:val="left" w:leader="dot" w:pos="${at}"/>`;

/** A worksheet, or its answer key, as a Word file on A4 with equations that can be edited. */
export function sheetDocx(p: Paper): Uint8Array {
  const used = new Map<string, { id: string; file: string }>();
  let n = 0;
  const picture = (m: RegExpMatchArray): string => {
    const media = p.media.get(m[1]);
    if (!media) return run("[Picture not available]", { i: true, color: "B3261E" });
    const hit = used.get(m[1]) ?? { id: `rIdP${used.size + 1}`, file: `image${used.size + 1}.${media.ext}` };
    used.set(m[1], hit);
    const crop = m[4] ? m[4].split(",").map(Number) : [0, 0, 0, 0];
    const [cw, ch] = [media.w * (1 - crop[0] - crop[2]), media.h * (1 - crop[1] - crop[3])];
    let w = Number(m[2]) || Math.min(cw, 420), h = Number(m[3]) && Number(m[2]) ? Number(m[3]) : (w * ch) / cw;
    if (w > WIDE) { h *= WIDE / w; w = WIDE; }
    if (h > 860) { w *= 860 / h; h = 860; }
    const size = `cx="${Math.round(w * EMU)}" cy="${Math.round(h * EMU)}"`;
    n++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${hit.file}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${hit.id}"/>${m[4] ? `<a:srcRect l="${Math.round(crop[0] * 1e5)}" t="${Math.round(crop[1] * 1e5)}" r="${Math.round(crop[2] * 1e5)}" b="${Math.round(crop[3] * 1e5)}"/>` : ""}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  /** `lead` starts the first line, such as the number of the question. */
  const mixed = (l: string, look?: Style) => splitImages(l).map((x) => { const m = x.match(IMAGE); return m ? picture(m) : inline(x, look); }).join("");
  const text = (s: string, o: Para & { lead?: string; look?: Style } = {}) => {
    const { lead, look, ...rest } = o;
    const lines = s.split("\n").filter((l) => l.trim());
    const out = lines.map((l, i) => {
      const m = l.trim().match(IMAGE);
      const head = i === 0 && lead ? lead : "";
      if (m) return (head ? para(head, rest) : "") + para(picture(m), { ...rest, before: 0 });
      return l.startsWith("- ") ? para(head + run("•  ", look) + mixed(l.slice(2), look), { ...rest, left: 360, before: i ? 0 : rest.before }) : para(head + mixed(l, look), { ...rest, before: i ? 0 : rest.before });
    });
    return out.length ? out.join("") : lead ? para(lead, rest) : "";
  };
  const body: string[] = [
    para(run("UK Academy Hạ Long", { b: true, color: "0C2352" }) + run(`\tGrade ${p.grade}${p.sheet ? `. ${p.sheet}` : ""}`), { tabs: `<w:tab w:val="right" w:pos="${RIGHT}"/>` }),
    para(inline(p.key ? `${p.title}: Answer key` : p.title), { style: "Title" }),
  ];
  if (p.draft) body.push(para(run("DRAFT: not approved by the teacher yet", { b: true, color: "B3261E" }), { center: true }));
  if (!p.key) body.push(para(run("Name: \t Class: \t Date: \t"), { before: 60, tabs: dots(5400) + dots(7500) + dots() }));
  if (p.intro.trim() && !p.key) body.push(text(p.intro, { before: 120, look: { i: true } }));
  p.questions.forEach((q, i) => {
    const lead = run(`${p.key ? "" : "Question "}${i + 1}. `, { b: true, color: "0C2352" });
    if (p.key) {
      const right = answerText(q);
      const from = originText(q);
      body.push(text(right ? (q.type === "mcq" ? `**${"ABCDEF"[Number(q.answer)]}.** ${right}` : right) : "No answer yet", { lead, before: 160, ...(!right && { look: { i: true, color: "B3261E" } }) }));
      if (q.explanation && q.explanation !== right) body.push(text(q.explanation, { left: 360 }));
      if (from) body.push(para(run(from, { i: true, size: 18, color: "4A5B80" }), { left: 360 }));
      return;
    }
    body.push(text(q.prompt, { lead, before: 200, keep: true }));
    if (p.both && q.prompt_vi) body.push(text(q.prompt_vi.split("\n").filter((l) => !IMAGE.test(l.trim())).join("\n"), { keep: true, look: { i: true, color: "4A5B80" } }));
    if (q.type === "mcq") {
      const list = (p.both ? optionTexts(q) : q.options).map((o, k) => run(`${"ABCDEF"[k]}. `, { b: true }) + inline(o));
      const long = Math.max(...(p.both ? optionTexts(q) : q.options).map((o) => o.replace(/\\[a-z]+|[{}$]/gi, "").length));
      const per = long <= 14 ? 4 : long <= 36 ? 2 : 1;
      for (let k = 0; k < list.length; k += per) body.push(para(list.slice(k, k + per).join(run("\t")), { left: 360, tabs: Array.from({ length: per - 1 }, (_, x) => `<w:tab w:val="left" w:pos="${360 + ((RIGHT - 360) / per) * (x + 1) | 0}"/>`).join("") }));
    } else if (q.type === "truefalse") body.push(para(run("☐ True      ☐ False"), { left: 360 }));
    else if (q.type === "open") for (let k = 0; k < 4; k++) body.push(para(run("\t"), { tabs: dots(), before: k ? 0 : 60 }));
    else body.push(para(run(`Answer: \t ${q.unit}`), { left: 360, tabs: dots(5000) }));
  });
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body.join("")}<w:sectPr><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1021" w:right="1134" w:bottom="1021" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const field = (f: string) => ['<w:fldChar w:fldCharType="begin"/>', `<w:instrText xml:space="preserve"> ${f} </w:instrText>`, '<w:fldChar w:fldCharType="separate"/>', "<w:t>1</w:t>", '<w:fldChar w:fldCharType="end"/>'].map((x) => `<w:r>${props({ size: 18 })}${x}</w:r>`).join("");
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${para(`${run(`Math in English${p.key ? ". For teachers only" : ""}. Page `, { size: 18 })}${field("PAGE")}${run(" / ", { size: 18 })}${field("NUMPAGES")}`, { center: true })}</w:ftr>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="24"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="60" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="120" w:after="120"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="0C2352"/><w:sz w:val="32"/></w:rPr></w:style></w:styles>`;
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const rels = (list: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list}</Relationships>`;
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'),
    "_rels/.rels": strToU8(rels(`<Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/>`)),
    "word/document.xml": strToU8(document), "word/styles.xml": strToU8(styles), "word/footer1.xml": strToU8(footer),
    "word/_rels/document.xml.rels": strToU8(rels(`<Relationship Id="rIdS" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rIdF" Type="${REL}/footer" Target="footer1.xml"/>${[...used.values()].map((u) => `<Relationship Id="${u.id}" Type="${REL}/image" Target="media/${u.file}"/>`).join("")}`)),
  };
  for (const [path, u] of used) files[`word/media/${u.file}`] = p.media.get(path)!.data;
  return zipSync(files);
}

/** One line for the teacher on where a question comes from. */
export function originText(q: SheetQuestion): string {
  const where = { source: `Original material, ${q.label}${q.edited ? ", edited by the teacher" : ""}`, ai: `Written by AI${q.label ? `, similar to ${q.label}` : ""}${q.edited ? ", edited by the teacher" : ""}`, translated: `Converted from Vietnamese by AI${q.edited ? ", edited by the teacher" : ""}`, teacher: "" }[q.origin ?? "teacher"];
  const filled = q.ai?.filter((x) => x !== "prompt_vi") ?? [];
  return [where, filled.length && q.origin !== "ai" ? `${filled.join(" and ")} by AI` : ""].filter(Boolean).join("; ");
}
