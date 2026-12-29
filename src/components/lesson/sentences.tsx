import { getT } from "@/lib/i18n";
import { textToSpeech } from "@/lib/lesson/speech";
import { MathInline } from "../math-text";
import { Speak } from "../speak";
import { Recorder } from "./recorder";

/** Sentence patterns to listen to, repeat and compare with one's own recording. */
export async function Sentences({ rows }: { rows: { en: string; vi?: string }[] }) {
  const { t } = await getT();
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-white">
      {rows.map((r, i) => {
        const say = textToSpeech(r.en);
        return (
          <li key={i} className="space-y-2 px-5 py-4">
            <p lang="en" className="font-semibold whitespace-pre-line"><MathInline text={r.en} /></p>
            {r.vi && <p lang="vi" className="tr whitespace-pre-line text-navy-soft"><MathInline text={r.vi} /></p>}
            <div className="flex flex-wrap items-center gap-2">
              <Speak text={say} />
              <Speak text={say} rate={0.55} label={t("Nghe chậm", "Slowly")} />
              <Recorder label={say || r.en} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
