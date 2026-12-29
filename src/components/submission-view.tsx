import { getT } from "@/lib/i18n";
import { db } from "@/lib/supabase/server";
import type { WorkFile } from "@/lib/types";

type Work = { content: string; link_url: string | null; files: WorkFile[] };

/** Text, link and one-hour private links to the files. */
export async function SubmissionView({ work }: { work: Work }) {
  const { t } = await getT();
  const signed = work.files.length ? (await (await db()).storage.from("project-files").createSignedUrls(work.files.map((f) => f.path), 3600)).data ?? [] : [];
  return (
    <div className="space-y-3">
      {work.content && <p className="max-w-prose break-words whitespace-pre-wrap">{work.content}</p>}
      {work.link_url && <p><a className="link break-all" href={work.link_url} target="_blank" rel="noopener noreferrer">{work.link_url}</a></p>}
      {work.files.length > 0 && (
        <ul className="space-y-1.5">
          {work.files.map((f) => {
            const url = signed.find((s) => s.path === f.path)?.signedUrl;
            return <li key={f.path} className="wrap-anywhere">{url ? <a className="link" href={url} target="_blank" rel="noopener noreferrer">{t("Mở tệp", "Open")} {f.name}</a> : <span className="text-wrong">{t("Không mở được tệp", "Could not open")} {f.name}</span>}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
