"use client";

import { useState } from "react";
import { browserDb } from "@/lib/supabase/browser";
import type { WorkFile } from "@/lib/types";
import { useT } from "./lang";

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const MAX = 5;
/** Uploads straight to private storage and puts the stored paths in the form. */
export function FilePicker({ folder, current }: { folder: string; current: WorkFile[] }) {
  const { t } = useT();
  const [files, setFiles] = useState(current);
  const [state, setState] = useState<"" | "busy" | string>("");
  const upload = async (input: HTMLInputElement) => {
    const list = [...(input.files ?? [])];
    if (!list.length) return;
    if (files.length + list.length > MAX) { input.value = ""; return setState(t(`Tối đa ${MAX} tệp.`, `At most ${MAX} files.`)); }
    setState("busy");
    let problem = "";
    for (const file of list) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!Object.hasOwn(TYPES, ext)) { problem = t("Chỉ nhận tệp PDF, PNG, JPG, DOCX hoặc PPTX.", "Only PDF, PNG, JPG, DOCX and PPTX files are accepted."); continue; }
      if (file.size > 10 * 1024 * 1024) { problem = t("Tệp lớn hơn 10 MB. Hãy dùng liên kết thay thế.", "The file is over 10 MB. Paste a link instead."); continue; }
      const path = `${folder}/${crypto.randomUUID()}.${ext}`;
      const { error } = await (await browserDb()).storage.from("project-files").upload(path, file, { contentType: TYPES[ext] });
      if (error) { problem = t("Chưa tải tệp lên được. Hãy thử lại.", "The upload failed. Try again."); continue; }
      setFiles((l) => [...l, { path, name: file.name.slice(-200) }]);
    }
    input.value = "";
    setState(problem);
  };
  return (
    <div>
      <input type="hidden" name="files" value={JSON.stringify(files)} />
      <label className="block">
        <span className="label">{t(`Tệp đính kèm (tối đa ${MAX} tệp, mỗi tệp 10 MB)`, `Attachments (up to ${MAX} files, 10 MB each)`)}</span>
        <input
          type="file"
          multiple
          className="field text-sm file:mr-3 file:rounded-md file:border-0 file:bg-mist file:px-3 file:py-1.5 file:font-semibold file:text-navy"
          accept={Object.keys(TYPES).map((x) => `.${x}`).join(",")}
          disabled={state === "busy" || files.length >= MAX}
          onChange={(e) => void upload(e.currentTarget)}
        />
      </label>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1.5 text-sm">
          {files.map((f) => <li key={f.path} className="flex items-center justify-between gap-3 rounded-lg bg-mist px-3 py-1.5"><span className="min-w-0 wrap-anywhere">{f.name}</span><button type="button" className="link" aria-label={`${t("Bỏ tệp", "Remove")} ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x.path !== f.path))}>{t("Bỏ tệp", "Remove")}</button></li>)}
        </ul>
      )}
      <p role="status" className="mt-1.5 text-sm empty:hidden">{state === "busy" ? t("Đang tải tệp lên…", "Uploading…") : state && <span className="font-semibold text-wrong">{state}</span>}</p>
    </div>
  );
}
