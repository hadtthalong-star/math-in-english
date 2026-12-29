"use client";

import { useEffect, useRef, useState } from "react";
import { CLICKS, shapesInner, shapesSvg, SIZE, type Shape } from "@/lib/teach/figure";
import { useT } from "../lang";
import { shrink } from "./upload";

/** Click-to-draw figures on squared paper. Returns the shapes and a picture of them. */
export function FigureMaker({ initial, onDone, onClose }: { initial: Shape[]; onDone: (shapes: Shape[], picture: { blob: Blob; w: number; h: number }) => Promise<void>; onClose: () => void }) {
  const { t } = useT();
  const box = useRef<HTMLDialogElement>(null);
  const [shapes, setShapes] = useState(initial);
  const [tool, setTool] = useState<Shape["k"]>("segment");
  const [at, setAt] = useState<[number, number][]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { box.current?.showModal(); }, []);
  const TOOLS: [Shape["k"], string, string][] = [
    ["segment", t("Đoạn thẳng", "Segment"), t("Bấm hai đầu đoạn thẳng.", "Click both ends.")], ["dashed", t("Nét đứt", "Dashed line"), t("Bấm hai đầu.", "Click both ends.")], ["arrow", t("Tia, vectơ", "Ray, vector"), t("Bấm gốc rồi bấm ngọn.", "Click the start, then the tip.")],
    ["polygon", t("Đa giác", "Polygon"), t("Bấm từng đỉnh, rồi bấm lại đỉnh đầu để khép hình.", "Click each corner, then the first one again to close it.")], ["circle", t("Đường tròn", "Circle"), t("Bấm tâm rồi bấm một điểm trên đường tròn.", "Click the centre, then a point on the circle.")],
    ["point", t("Điểm", "Point"), t("Nhập tên điểm rồi bấm vị trí.", "Type its name, then click.")], ["angle", t("Kí hiệu góc", "Angle mark"), t("Bấm một điểm trên cạnh, đỉnh, rồi điểm trên cạnh kia. Góc vuông tự có ô vuông.", "Click a point on one side, the vertex, then the other side. A right angle gets a square.")],
    ["text", t("Chữ, số đo", "Text"), t("Nhập chữ rồi bấm vị trí.", "Type the text, then click.")], ["axes", t("Hệ trục Oxy", "Axes"), t("Bấm vị trí gốc tọa độ. Một đơn vị là một ô.", "Click the origin. One unit is one square.")],
  ];
  const named = ["segment", "point", "angle", "text"].includes(tool);
  const add = (p: [number, number][]) => { setShapes((l) => [...l, { k: tool, p, ...(named && name.trim() && { s: name.trim() }) }]); setAt([]); if (named) setName(""); };
  const click = (e: React.PointerEvent<SVGSVGElement>) => {
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const c = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const snap = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v / 10) * 10));
    const p: [number, number] = [snap(c.x, SIZE.w), snap(c.y, SIZE.h)];
    setError("");
    if (tool === "text" && !name.trim()) return setError(t("Hãy nhập chữ trước.", "Type the text first."));
    const last = at.at(-1);
    if (last && last[0] === p[0] && last[1] === p[1]) return;
    if (tool === "polygon") {
      if (at.length > 2 && Math.hypot(p[0] - at[0][0], p[1] - at[0][1]) < 15) return add(at);
      return at.length < 20 ? setAt([...at, p]) : undefined;
    }
    const next = [...at, p];
    if (next.length === CLICKS[tool]) add(next); else setAt(next);
  };
  const done = async () => {
    setBusy(true); setError("");
    try {
      const { svg, w, h } = shapesSvg(shapes);
      const image = Object.assign(new Image(), { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: w * 2, height: h * 2 });
      canvas.getContext("2d")!.drawImage(image, 0, 0, w * 2, h * 2);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
      if (!blob) throw new Error("no picture");
      await onDone(shapes, { blob: (await shrink(blob, 1600)).blob, w, h });
    } catch { setError(t("Chưa lưu được hình. Hãy thử lại.", "The figure could not be saved. Try again.")); setBusy(false); }
  };
  return (
    <dialog ref={box} aria-label={t("Vẽ hình", "Draw a figure")} onClose={onClose} className="m-auto w-[min(56rem,96vw)] rounded-xl p-5 text-navy backdrop:bg-navy-deep/60">
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t("Công cụ vẽ", "Tools")}>
        {TOOLS.map(([k, label]) => <button key={k} type="button" aria-pressed={k === tool} className={`btn btn-sm ${k === tool ? "" : "btn-line"}`} onClick={() => { setTool(k); setAt([]); setError(""); }}>{label}</button>)}
      </div>
      <div className="mb-3 flex min-h-19 flex-wrap items-end gap-4">
        <p className="min-w-0 flex-1 basis-60 text-sm text-navy-soft">{TOOLS.find(([k]) => k === tool)![2]}</p>
        {named && <label className="block"><span className="label">{tool === "text" ? t("Chữ", "Text") : t("Nhãn (nếu có), ví dụ A, 5 cm, 60°", "Label, if any: A, 5 cm, 60°")}</span><input className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} /></label>}
      </div>
      <svg viewBox={`0 0 ${SIZE.w} ${SIZE.h}`} className="mx-auto block touch-none rounded-lg border border-line bg-white" style={{ cursor: "crosshair", aspectRatio: `${SIZE.w} / ${SIZE.h}`, width: "min(100%, 82vh)" }} role="img" aria-label={t(`Bản vẽ có ${shapes.length} nét`, `Drawing with ${shapes.length} shapes`)} onPointerDown={click}>
        <g stroke="#e3e8f2">{Array.from({ length: 25 }, (_, i) => <line key={`v${i}`} x1={i * 20} x2={i * 20} y2={SIZE.h} />)}{Array.from({ length: 17 }, (_, i) => <line key={`h${i}`} y1={i * 20} y2={i * 20} x2={SIZE.w} />)}</g>
        <g dangerouslySetInnerHTML={{ __html: shapesInner(shapes) }} />
        {at.length > 1 && <polyline points={at.map((p) => p.join()).join(" ")} fill="none" stroke="#f6b91b" strokeWidth={2} />}
        {at.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={5} fill="#f6b91b" stroke="#0c2352" />)}
      </svg>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-gold" disabled={busy || !shapes.length} onClick={() => void done()}>{busy ? t("Đang lưu…", "Saving…") : t("Đưa hình vào câu hỏi", "Put it in the question")}</button>
        <button type="button" className="btn btn-line" disabled={!at.length && !shapes.length} onClick={() => (at.length ? setAt(at.slice(0, -1)) : setShapes(shapes.slice(0, -1)))}>{t("Bỏ nét cuối", "Undo")}</button>
        <button type="button" className="btn btn-line" onClick={() => box.current?.close()}>{t("Hủy", "Cancel")}</button>
      </div>
      <p role="status" className="mt-2 text-sm font-semibold text-wrong empty:hidden">{error}</p>
    </dialog>
  );
}
