import { blockText, type Fixes } from "@/lib/import/text";
import { getT } from "@/lib/i18n";
import { wordsIn } from "@/lib/lesson/hints";
import { splitExercises, type Exercise } from "@/lib/lesson/source";
import type { LessonSection } from "@/lib/lesson/load";
import type { Item } from "@/lib/lesson/steps";
import type { Vocab } from "@/lib/types";
import { MaterialView } from "../material-view";
import { ItemCard } from "./item-card";

export type Answers = Map<string, { response: string; correct: boolean | null }>;
type View = { urls: Record<string, string>; vi?: Record<string, string> };

/** The exercise an item was taken from, as printed in the source. */
export function exerciseOf(item: Item, sheets: LessonSection[]): { exercise: Exercise; section: LessonSection } | null {
  const section = item.exercise === null ? undefined : sheets.find((s) => s.id === item.section_id);
  const exercise = section && splitExercises(section.blocks, section.fixes).exercises.find((e) => e.no === item.exercise);
  return exercise ? { exercise, section: section! } : null;
}

type Props = { lessonId: string; section: LessonSection; items: Item[]; answers: Answers; words: Vocab[]; examples: boolean; preview: boolean } & View;

/** The original worksheet with an answer box under each exercise. */
export async function PracticeSheet({ lessonId, section, items, answers, words, examples, preview, urls, vi }: Props) {
  const { t } = await getT();
  const view = { urls, vi, fixes: section.fixes as Fixes };
  const { lead, exercises } = splitExercises(section.blocks, section.fixes);
  // Leave out a lone "Worksheet" heading: the page already has one.
  const intro = lead.filter((b) => !/^\W*(\d+\W*)?worksheet\W*$/i.test(blockText(b, section.fixes)));
  return (
    <div className="space-y-8">
      {(intro.length > 0 || !exercises.length) && <div className="card"><MaterialView blocks={exercises.length ? intro : section.blocks} {...view} /></div>}
      {exercises.map((e, n) => (
        <section key={n} aria-label={`Exercise ${e.no}`} className="space-y-3">
          <div className="card"><MaterialView blocks={e.blocks} {...view} /></div>
          {items.filter((i) => i.section_id === section.id && i.exercise === e.no).map((i) => (
            <ItemCard
              key={i.id} item={i} prompt={false} preview={preview} before={answers.get(i.id)}
              heading={`Exercise ${e.no}${i.part && `, ${i.part})`}`}
              hint={{ words: wordsIn(i.prompt_en, words.filter((w) => w.meaning_vi)), ...(examples && { href: `/lessons/${lessonId}?step=paragraph`, link: t("Xem lại ví dụ có lời giải", "Look back at the worked examples") }) }}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
