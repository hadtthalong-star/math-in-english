"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "../lang";

const never = () => () => {};

/** Records the student's voice for them to replay. The sound stays in this tab and is never uploaded. */
export function Recorder({ label }: { label: string }) {
  const { t } = useT();
  const supported = useSyncExternalStore(never, () => "MediaRecorder" in window && !!navigator.mediaDevices, () => false);
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => () => { rec.current?.stream.getTracks().forEach((x) => x.stop()); }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (!supported) return null;
  const start = async () => {
    setError("");
    setState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((x) => x.stop());
        setUrl(URL.createObjectURL(new Blob(parts, { type: r.mimeType })));
        setState("idle");
      };
      speechSynthesis?.cancel();
      r.start();
      rec.current = r;
      setState("recording");
      setTimeout(() => r.state === "recording" && r.stop(), 60000);
    } catch {
      setState("idle");
      setError(t("Chưa dùng được micro. Hãy cho phép trang web dùng micro rồi thử lại.", "The microphone is not available. Allow this site to use it and try again."));
    }
  };
  return (
    <>
      <button
        type="button" className={`btn btn-sm ${state === "recording" ? "btn-gold" : "btn-line"}`} disabled={state === "asking"}
        aria-label={`${state === "recording" ? t("Dừng ghi âm", "Stop recording") : t("Ghi âm", "Record")}: ${label}`}
        onClick={() => (state === "recording" ? rec.current?.stop() : void start())}
      >
        {state === "recording" ? t("Dừng", "Stop") : url ? t("Ghi lại", "Record again") : t("Ghi âm", "Record")}
      </button>
      {url && <audio controls src={url} className="h-9 max-w-full" aria-label={t("Bản ghi của em", "Your recording")} />}
      {error && <span role="alert" className="text-sm font-semibold text-wrong">{error}</span>}
    </>
  );
}
