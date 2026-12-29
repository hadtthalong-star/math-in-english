import { MathText } from "./math-text";
import { Rich } from "./teach/rich";

type Props = { text: string; lang?: string; urls?: Record<string, string>; /** Original text: its line breaks count. */ source?: boolean };
export const Prompt = ({ text, lang, urls, source }: Props) =>
  source || text.includes("[[image:") ? <div lang={lang} className="max-w-prose leading-relaxed"><Rich text={text} urls={urls} /></div> : <MathText lang={lang} text={text} />;
/** One line for lists, without the picture codes. */
export const shortPrompt = (text: string) => text.replace(/^\s*\[\[image:[^\]]*\]\]\s*$/gm, "").replace(/\[\[image:[^\]]*\]\]/g, "[…]").replace(/\s+/g, " ").trim();
