"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { addSource, runSource } from "@/actions/materials";
import { browserDb } from "@/lib/supabase/browser";
import { GRADES } from "@/lib/types";
import { useT } from "./lang";
import { Field } from "./ui";

const TYPES = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf" };
type State = { text?: string; error?: string; busy?: boolean };

/** Runs the extraction step by step until the file is ready. */
function useRunner() {
  const { t } = useT();
  const router = useRouter();
  const [state, setState] = useState<State>({});
  const run = async (id: string) => {
    setState({ busy: true, text: t("Đang trích xuất nội dung…", "Extracting the content…") });
    try {
      for (;;) {
        const { step, error } = await runSource(id);
        if (!step) { setState({ error }); return router.refresh(); }
        if (step.state === "ready") return router.push(`/teacher/materials/${id}`);
        if (step.state === "reading") setState({ busy: true, text: t(`AI Vision đã đọc ${step.done}/${step.total} nhóm trang…`, `AI Vision has read ${step.done} of ${step.total} page groups…`) });
        else await new Promise((r) => setTimeout(r, 5000));
      }
    } catch {
      setState({ error: t("Mất kết nối. Bấm Tiếp tục để chạy tiếp; phần đã đọc được giữ lại.", "Connection lost. Press Continue to carry on; what was read is kept.") });
      router.refresh();
    }
  };
  return { state, setState, run };
}

const Status = ({ state }: { state: State }) => (
  <p role="status" className={`text-sm font-semibold empty:hidden ${state.error ? "text-wrong" : ""}`}>{state.error ?? state.text}</p>
);

export function MaterialRun({ id, label }: { id: string; label: string }) {
  const { state, run } = useRunner();
  return (
    <div className="space-y-2">
      <button type="button" className="btn btn-sm" disabled={state.busy} onClick={() => void run(id)}>{label}</button>
      <Status state={state} />
    </div>
  );
}

export function MaterialUpload({ ocr }: { ocr: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const { state, setState, run } = useRunner();
  // A file chosen before the page is interactive would be missed, so the picker waits.
  const live = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [grade, setGrade] = useState(6);
  const kind = file?.name.toLowerCase().match(/\.(docx|pdf)$/)?.[1] as keyof typeof TYPES | undefined;
  const pick = (f: File | null) => {
    setFile(f);
    setState({});
    if (!f) return;
    setTitle(f.name.replace(/\.[^.]+$/, ""));
    const g = Number(f.name.match(/(?:grade|lớp|lop|khối|khoi)[\s_-]*([6-9])/i)?.[1]);
    if (g) setGrade(g);
  };
  const send = async () => {
    if (!file || !kind) return setState({ error: t("Hãy chọn tệp DOCX hoặc PDF.", "Choose a DOCX or PDF file.") });
    if (file.size > 50 * 1024 * 1024) return setState({ error: t("Tệp lớn hơn 50 MB.", "The file is over 50 MB.") });
    setState({ busy: true, text: t("Đang kiểm tra tệp…", "Checking the file…") });
    try {
      const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const sha256 = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
      const added = await addSource({ title, file_name: file.name.slice(-200), kind, size_bytes: file.size, sha256, grade });
      if (added.error || !added.id) return setState({ error: added.error });
      if (added.exists) return router.push(`/teacher/materials/${added.id}?same=1`);
      setState({ busy: true, text: t("Đang tải tệp lên…", "Uploading…") });
      // Some computers report no type, or a wrong one, for Word files; the store checks it.
      const { error } = await (await browserDb()).storage.from("materials").upload(added.path!, new Blob([file], { type: TYPES[kind] }), { contentType: TYPES[kind] });
      if (error && !/exist|duplicate/i.test(error.message)) return setState({ error: t("Chưa tải tệp lên được. Hãy thử lại.", "The upload failed. Try again.") });
      if (added.copy) return router.push(`/teacher/materials/${added.id}?same=pdf`);
      await run(added.id);
    } catch {
      setState({ error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") });
    }
  };
  return (
    <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Field label={t("Tệp học liệu (DOCX hoặc PDF, tối đa 50 MB)", "Material file (DOCX or PDF, up to 50 MB)")}>
        <input type="file" accept=".docx,.pdf" disabled={!live || state.busy} onChange={(e) => pick(e.target.files?.[0] ?? null)}
          className="field text-sm file:mr-3 file:rounded-md file:border-0 file:bg-mist file:px-3 file:py-1.5 file:font-semibold file:text-navy" />
      </Field>
      {kind === "pdf" && (
        <p className={`text-sm ${ocr ? "text-navy-soft" : "font-semibold text-wrong"}`}>
          {ocr
            ? t("Bản PDF của tệp Word đã nhập được gắn vào tài liệu đó. PDF khác được gửi tới Claude (Anthropic) để đọc theo từng nhóm trang. Không tải lên tệp có thông tin cá nhân của học sinh.", "The PDF copy of an imported Word file is attached to it. Any other PDF is sent to Claude (Anthropic) and read in groups of pages. Do not upload files with students' personal information.")
            : t("Bản PDF của tệp Word đã nhập vẫn gắn kèm được. PDF khác chưa đọc được vì máy chủ chưa có khóa AI Vision.", "The PDF copy of an imported Word file can still be attached. Other PDFs cannot be read: the server has no AI Vision key.")}
        </p>
      )}
      <Field label={t("Tên tài liệu", "Title")}><input className="field" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label={t("Khối lớp", "Grade")}>
        <select className="field" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
      </Field>
      <button className="btn btn-gold" disabled={state.busy}>{state.busy ? t("Đang xử lý…", "Working…") : t("Tải lên và trích xuất", "Upload and extract")}</button>
      <Status state={state} />
    </form>
  );
}
