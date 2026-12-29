"use client";

import { useState, useTransition } from "react";
import type { Result } from "@/lib/action";
import { useT } from "./lang";

type Props = {
  action: (data: FormData) => Promise<Result>;
  submit: string;
  children?: React.ReactNode;
  className?: string;
  buttonClass?: string;
  /** Asks before sending; use for deletions. */
  confirm?: string;
  reset?: boolean;
  /** A second button; its name is sent with the form. */
  also?: { name: string; label: string; className?: string };
};

/** Every form goes through here: pending state, error and success messages, input kept on error. */
export function ActionForm({ action, submit, children, className = "space-y-4", buttonClass = "btn", confirm, reset, also }: Props) {
  const { t } = useT();
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const form = e.currentTarget;
        const data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
        setResult({});
        start(async () => {
          try {
            const r = (await action(data)) ?? {};
            setResult(r);
            if (reset && r.ok) form.reset();
          } catch (error) {
            // Redirects from server actions travel as errors and must pass through.
            if (error && typeof error === "object" && "digest" in error) throw error;
            setResult({ error: t("Mất kết nối. Hãy thử lại.", "Connection lost. Try again.") });
          }
        });
      }}
    >
      {children}
      <button className={buttonClass} disabled={pending}>
        {pending ? t("Đang xử lý…", "Working…") : submit}
      </button>
      {also && <button className={`ml-3 ${also.className ?? "btn btn-gold"}`} name={also.name} value="1" disabled={pending}>{also.label}</button>}
      <p role="status" className={`text-sm font-semibold empty:hidden ${result.error ? "text-wrong" : "text-[var(--color-right)]"}`}>
        {result.error ?? result.ok}
      </p>
    </form>
  );
}
