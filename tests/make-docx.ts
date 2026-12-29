// A small Word file with the same structure as the grade 6-9 sample documents. The wording is our own.
import { strToU8, zipSync } from "fflate";

const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
const r = (s: string) => `<w:r><w:t xml:space="preserve">${s}</w:t></w:r>`;
const mr = (s: string) => `<m:r><m:t>${s}</m:t></m:r>`;
export const frac = (a: string, b: string) => `<m:oMath><m:f><m:num>${mr(a)}</m:num><m:den>${mr(b)}</m:den></m:f></m:oMath>`;
const raw = (inner: string, style = "") => `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${inner}</w:p>`;
const p = (s: string) => raw(r(s));
const h1 = (s: string) => raw(r(s), "Heading1");
const h2 = (s: string) => raw(r(s), "Heading2");
const table = (rows: string[][]) => `<w:tbl>${rows.map((cells) => `<w:tr>${cells.map((c) => `<w:tc>${c.startsWith("<") ? c : p(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
const image = `<w:r><w:drawing><wp:inline><wp:extent cx="952500" cy="952500"/><wp:docPr id="1" name="Square" descr="A square"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId9"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNkYPhfz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC", "base64"));

/** `mark` makes each file different, because identical files are imported only once. */
export function makeDocx(mark = "", grade = 6): Uint8Array {
  const body = [
    p(`Sample material, grade ${grade} ${mark}`),
    h1("PART 1: VOCABULARY AND WORKSHEETS"),
    h2("CHAPTER 1: FRACTIONS"),
    table([["Lessons", "Objective"], ["1. Comparing fractions", "- Compare two fractions."]]),
    h2("Lesson 1. Comparing fractions"),
    p("1. Key vocabulary"),
    table([["English", "Vietnamese", "Example sentence"], ["numerator", "tử số", raw(r("The numerator of ") + frac("3", "5") + r(" is 3."))], ["denominator", "mẫu số", ""]]),
    p("How to read mathematical notations"),
    table([["Notation", "How to read it"], [raw(frac("3", "5")), "three fifths"]]),
    p("2. Useful mathematical expressions"),
    p("- Which fraction is greater?"),
    p("3. Worked examples"),
    p("Example 1. Look at the square."),
    raw(image),
    raw(r("One part is ") + frac("1", "4") + r(".")),
    p("4. Worksheet"),
    p("Exercise 1. Compare the two fractions."),
    p("Exercise 2. Write a fraction between them."),
    h2("KEYS"),
    table([["Lessons", "Answer Key"], ["Comparing fractions", "Ex 1. The first."]]),
    h1("PART 2: LESSON PLANS"),
    h2("Lesson 1. Comparing fractions"),
    p("I. Objectives"),
    p("Students compare fractions in English."),
    h1("PART 4: MINI PROJECTS"),
    h2("MINI PROJECT CHAPTER 1: A FAIR PIZZA"),
    p("Cut a paper pizza and describe each part."),
    table([["Criterion", "Points"], ["Correct mathematics", "6"], ["Clear English", "4"], ["Total", "10"]]),
  ].join("");
  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>`),
    "word/styles.xml": strToU8(`<?xml version="1.0"?><w:styles ${NS}><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style></w:styles>`),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`),
    "word/media/image1.png": PNG,
  });
}
