// Britfone puts the stress mark before the vowel; dictionaries put it before the syllable.
const CONS = "bdfhklmnprstvwzðŋɡɹʃθʒjg";
const ONSETS = new Set(["pl", "pɹ", "pj", "bl", "bɹ", "bj", "tɹ", "tj", "tw", "dɹ", "dj", "dw", "kl", "kɹ", "kw", "kj", "gl", "gɹ", "gw", "fl", "fɹ", "fj", "vj", "θɹ", "ʃɹ", "sp", "st", "sk", "sm", "sn", "sl", "sw", "mj", "nj", "hj", "tʃ", "dʒ", "spɹ", "spl", "stɹ", "skɹ", "skw", "stj", "skj"]);

export function tidy(ipa: string) {
  const s = ipa.replace(/([ˈˌ])/g, "|$1|").split("|");
  for (let i = 1; i < s.length; i += 2) {
    const before = s[i - 1];
    let n = 0;
    while (n < before.length && CONS.includes(before[before.length - 1 - n])) n++;
    const cluster = before.slice(before.length - n);
    // At the start of a word the whole cluster belongs to the first syllable.
    const start = n === before.length && i === 1;
    let take = start ? cluster.length : cluster.at(-1) === "ŋ" ? 0 : Math.min(1, cluster.length);
    if (!start) for (const k of [2, 3]) if (cluster.length >= k && ONSETS.has(cluster.slice(-k))) take = k;
    s[i - 1] = before.slice(0, before.length - take);
    s[i + 1] = cluster.slice(cluster.length - take) + s[i + 1];
  }
  return s.join("").replace(/^ˈ(?=[^aeiouæɑɒɔəɛɜɪʊʌɐ]*[aeiouæɑɒɔəɛɜɪʊʌɐ](?:[aeɪʊə]|ː)*[^aeiouæɑɒɔəɛɜɪʊʌɐː]*$)/, "").replaceAll("ɹ", "r").replaceAll("ɛ", "e").replaceAll("ɐ", "ʌ").replaceAll("g", "ɡ");
}

/** `dict` returns finished transcriptions; Britfone entries go through `tidy` first. */
export function ipaOf(term: string, dict: (word: string) => string | undefined): string {
  const one = (w: string): string | null => {
    const hit = dict(w);
    if (hit) return hit;
    // Regular plural of a known word.
    const stem = w.endsWith("s") ? dict(w.slice(0, -1)) : undefined;
    return stem ? stem + (/[szʃʒ]$|tʃ$|dʒ$/.test(stem) ? "ɪz" : /[ptkfθ]$/.test(stem) ? "s" : "z") : null;
  };
  const variants = term
    .replace(/\*\*/g, "")
    .replace(/\((?:n|v|adj|adv|noun|verb|phr|prep|abbr)\.?\)/gi, " ")
    // "(GCF)" repeats the term as an abbreviation.
    .replace(/\([A-Z]{2,4}\)/g, " ")
    .toLowerCase().replaceAll("’", "'").split(/[\n;/]|\((?:also|or)?:?|\)/).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const v of variants) {
    if (/[^a-z' ,.-]/.test(v)) return "";
    const words = v.split(/[^a-z']+/).filter(Boolean).map(one);
    if (!words.length || words.some((w) => w === null)) return "";
    out.push(words.join(" "));
  }
  return out.length ? `/${out.join("/, /")}/` : "";
}
