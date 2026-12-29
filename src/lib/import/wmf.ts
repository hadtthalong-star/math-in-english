/** Draws the simple WMF pictures that MathType stores next to its formulas as SVG. Returns null when a record is not understood. */
const SYMBOL: Record<number, string> = {
  0x2d: "−", 0xb0: "°", 0xb1: "±", 0xb3: "≥", 0xa3: "≤", 0xb4: "×", 0xb8: "÷", 0xb9: "≠", 0xba: "≡", 0xbb: "≈", 0xd0: "∠", 0xd7: "⋅", 0xd6: "√", 0x5e: "⊥", 0xce: "∈", 0xcf: "∉",
  0xde: "⇒", 0xdb: "⇔", 0xae: "→", 0xab: "↔", 0xa5: "∞", 0xc6: "∅", 0xc7: "∩", 0xc8: "∪", 0x40: "≅", 0x7e: "∼", 0x61: "α", 0x62: "β", 0x67: "γ", 0x64: "δ", 0x44: "Δ", 0x71: "θ", 0x70: "π", 0x6c: "λ", 0x6d: "μ", 0x6a: "φ", 0x77: "ω", 0x57: "Ω",
};
const EXTRA: Record<number, string> = { 0x56: "△", 0x6f: "∘", 0x50: "∥", 0x4c: "…", 0x4b: "…", 0xb5: "hat", 0xb7: "hat" };
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

export function wmfToSvg(bytes: Uint8Array): { svg: string; text: string } | null {
  try {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let o = (v.getUint32(0, true) === 0x9ac6cdd7 ? 22 : 0) + 18;
    type Font = { h: number; italic: boolean; bold: boolean; name: string };
    const objects: (Font | "other" | undefined)[] = [];
    const add = (x: Font | "other") => { const free = objects.indexOf(undefined); if (free < 0) objects.push(x); else objects[free] = x; };
    let font: Font = { h: 200, italic: false, bold: false, name: "" };
    let [ox, oy, w, h, cx, cy, align] = [0, 0, 0, 0, 0, 0, 0];
    const out: string[] = [];
    let text = "";
    const hats: { x: number; h: number }[] = [];
    const glyphs: { ch: string; x: number; end: number }[] = [];
    while (o + 6 <= bytes.length) {
      const size = v.getUint32(o, true) * 2, fn = v.getUint16(o + 4, true), p = o + 6;
      if (size < 6 || fn === 0) break;
      const i16 = (k: number) => v.getInt16(p + k * 2, true);
      if (fn === 0x20b) [oy, ox] = [i16(0), i16(1)];
      else if (fn === 0x20c) [h, w] = [i16(0), i16(1)];
      else if (fn === 0x12e) align = v.getUint16(p, true);
      else if (fn === 0x2fb) {
        let name = "";
        for (let k = p + 18; k < o + size && bytes[k]; k++) name += String.fromCharCode(bytes[k]);
        add({ h: Math.abs(i16(0)), bold: i16(4) > 500, italic: bytes[p + 10] !== 0, name });
      } else if (fn === 0x2fa || fn === 0x2fc || fn === 0xf7) add("other");
      else if (fn === 0x12d) { const x = objects[v.getUint16(p, true)]; if (x && x !== "other") font = x; }
      else if (fn === 0x1f0) objects[v.getUint16(p, true)] = undefined;
      else if (fn === 0x214) [cy, cx] = [i16(0), i16(1)];
      else if (fn === 0x213) {
        out.push(`<path d="M${cx} ${cy}L${i16(1)} ${i16(0)}" stroke="#000" stroke-width="${Math.max(8, h / 45)}"/>`);
        [cy, cx] = [i16(0), i16(1)];
      } else if (fn === 0xa32) {
        const [count, opt] = [i16(2), i16(3)];
        // Flag 1 = write at the current point instead of the coordinates in the record.
        const [x, top] = align & 1 ? [cx, cy] : [i16(1), i16(0)];
        // TextAlign 24 = y is the baseline, 8 = bottom, 0 = top of the letters.
        const y = top + ((align & 24) === 24 ? 0 : (align & 8) ? -0.22 : 0.89) * font.h;
        const start = p + 8 + (opt & 6 ? 8 : 0);
        const dx = start + count + (count % 2);
        let at = x;
        for (let k = 0; k < count; k++) {
          const code = bytes[start + k];
          const step = dx + k * 2 + 2 <= o + size ? v.getInt16(dx + k * 2, true) : font.h * 0.5;
          const table = font.name === "Symbol" ? SYMBOL : font.name === "MT Extra" ? EXTRA : null;
          const ch = table ? (table[code] ?? (table === SYMBOL && code < 0x40 ? String.fromCharCode(code) : undefined)) : code < 0x80 || code >= 0xa0 ? String.fromCharCode(code) : undefined;
          if (ch === undefined) return null;
          if (ch === "hat") hats.push({ x: at, h: font.h });
          else {
            out.push(`<text x="${at}" y="${y}" font-size="${font.h}"${font.italic ? ' font-style="italic"' : ""}${font.bold ? ' font-weight="bold"' : ""}>${esc(ch)}</text>`);
            glyphs.push({ ch, x: at, end: at + Math.min(step, font.h * 0.7) });
            text += ch;
          }
          at += step;
        }
        if (align & 1) cx = at;
      } else if (![0x626, 0x102, 0x201, 0x209, 0x103, 0x106, 0x107, 0x1e, 0x127, 0x20d, 0x20e].includes(fn)) return null;
      o += size;
    }
    if (!w || !h || !out.length) return null;
    // The accent glyph starts at the first letter it covers; draw it over that whole word.
    for (const a of hats) {
      const row = glyphs.filter((g) => /\p{L}/u.test(g.ch) && g.x >= a.x - a.h * 0.4).sort((p, q) => p.x - q.x);
      const letters = row.filter((_, k) => row.slice(0, k + 1).every((g, m) => !m || g.x - row[m - 1].end < a.h * 0.4));
      if (!letters.length) return null;
      const l = letters[0].x, r = letters[letters.length - 1].end;
      const top = oy + h * 0.2;
      out.push(`<path d="M${l} ${top}L${(l + r) / 2} ${oy + h * 0.06}L${r} ${top}" fill="none" stroke="#000" stroke-width="${h / 40}"/>`);
    }
    return { text, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ox} ${oy} ${w} ${h}" font-family="'Times New Roman',Tinos,serif">${out.join("")}</svg>` };
  } catch {
    return null;
  }
}
