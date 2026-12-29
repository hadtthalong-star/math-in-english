import { browserDb } from "@/lib/supabase/browser";

export const FILES = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", png: "image/png", jpg: "image/jpeg", gif: "image/gif" } as const;
export type Ext = keyof typeof FILES;

/** Stores a file in the teacher's own folder and returns its path. */
export async function store(file: Blob, ext: Ext): Promise<string> {
  const db = await browserDb();
  const { data } = await db.auth.getUser();
  if (!data.user) throw new Error("signed out");
  const path = `sheets/${data.user.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from("sheets").upload(path, new Blob([file], { type: FILES[ext] }), { contentType: FILES[ext] });
  if (error) throw error;
  return path;
}

/** A photo from a phone is far larger than needed; a smaller one loads faster and costs less to read. */
export async function shrink(file: Blob, max: number): Promise<{ blob: Blob; ext: Ext; w: number; h: number }> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const [w, h] = [Math.round(image.width * scale), Math.round(image.height * scale)];
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);
  const ext = file.type === "image/jpeg" ? "jpg" : "png";
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, FILES[ext], 0.9));
  if (!blob) throw new Error("no picture");
  return { blob, ext, w, h };
}
