/** Key words of the lesson that appear in a question, longest first, so "common factor" wins over "factor". */
export function wordsIn(text: string, words: { term_en: string; meaning_vi: string }[], max = 5) {
  let rest = text.toLowerCase();
  const out: { en: string; vi: string }[] = [];
  const clean = words
    .map((w) => ({ en: w.term_en, vi: w.meaning_vi, find: w.term_en.replace(/\([^)]*\)/g, " ").split(/[/;\n]/)[0].trim().toLowerCase() }))
    .filter((w) => w.find.length > 2 && !w.find.includes("$"))
    .sort((a, b) => b.find.length - a.find.length);
  for (const w of clean) {
    const re = new RegExp(`(?<![\\p{L}-])${w.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|es)?(?![\\p{L}-])`, "gu");
    if (out.length >= max || !re.test(rest) || out.some((x) => x.en === w.en)) continue;
    rest = rest.replace(re, " ");
    out.push({ en: w.en, vi: w.vi });
  }
  return out;
}
